import { describe, expect, test } from "bun:test";
import { inflateRawSync } from "node:zlib";

import { compress, store } from "../conformance/zip";
import { compareDecimals, isDecimal } from "./decimal";
import { scan } from "./json";
import { isLanguageTag } from "./language";
import { parents, withinPathLimits } from "./paths";
import { spdxLicenses } from "./spdx";
import { hasLength } from "./values";

describe("JSON scan", () => {
  const faults = (text: string) => scan(text).map(({ id }) => id);

  test("accepts what RFC 8259 does", () => {
    for (const text of [
      "{}",
      " [ ] ",
      '"\\" \\\\ \\/ \\b \\f \\n \\r \\t \\u00Ff"',
      "-0",
      "1.5e-10",
      "[true,false,null,{}]",
      '{"a":{"a":1},"b":[{"a":1},{"a":2}]}',
      '"\\ud83d\\ude00 \u007f  "',
    ]) {
      expect({ text, faults: faults(text) }).toEqual({ text, faults: [] });
      expect(() => JSON.parse(text)).not.toThrow();
    }
  });

  test("rejects what RFC 8259 does", () => {
    for (const text of [
      "",
      " ",
      "{",
      "}",
      "[1,]",
      "[,1]",
      '{"a"}',
      '{"a":}',
      '{"a":1,}',
      "{a:1}",
      "[1 2]",
      "1 2",
      "01",
      "1.",
      ".1",
      "+1",
      "1e",
      "-",
      "tru",
      "truex",
      '"a',
      '"\n"',
      '"\\x"',
      '"\\u12"',
      "[1}",
      "{} {}",
      " {}",
    ]) {
      expect({ text, faults: faults(text) }).toEqual({ text, faults: ["JSON-1"] });
      expect(() => JSON.parse(text)).toThrow();
    }
  });

  test("compares names after decoding", () => {
    expect(faults('{"a":1,"\\u0061":2}')).toEqual(["JSON-3"]);
    expect(faults('{"__proto__":1,"__proto__":2}')).toEqual(["JSON-3"]);
    expect(faults('{"é":1,"e\\u0301":2}')).toEqual([]);
  });

  test("reports each rule once, and goes on after all but syntax and depth", () => {
    expect(faults('{"a":"\\ud800","a":"\\ud800","b":1e999,"c":}')).toEqual([
      "JSON-4",
      "JSON-3",
      "JSON-6",
      "JSON-1",
    ]);
  });

  test("bounds depth without recursion", () => {
    expect(faults("[".repeat(32) + "]".repeat(32))).toEqual([]);
    expect(faults("[".repeat(33) + "]".repeat(33))).toEqual(["JSON-5"]);
    expect(faults('{"a":'.repeat(1_000_000))).toEqual(["JSON-5"]);
  });

  test("reads long strings and many values", () => {
    const long = JSON.stringify(["\n".repeat(4_000_000), "a".repeat(8_000_000)]);
    expect(faults(long)).toEqual([]);
    expect(faults(`[${"0,".repeat(1_000_000)}0]`)).toEqual([]);
  });
});

describe("language tags", () => {
  test("follow the grammar of RFC 5646", () => {
    for (const tag of ["de", "zh-cmn-Hans-CN", "hy-Latn-IT-arevela", "en-a-myext-b-other"]) {
      expect({ tag, valid: isLanguageTag(tag) }).toEqual({ tag, valid: true });
    }
    // One letter, a digit as language, two regions, a variant of four letters.
    for (const tag of ["a", "12", "de-DE-AT", "en-abcd-efgh", "en--US", "x-abcdefghi", "i-foo"]) {
      expect({ tag, valid: isLanguageTag(tag) }).toEqual({ tag, valid: false });
    }
  });
});

describe("decimals", () => {
  test("compare exactly", () => {
    const order = ["-100", "-99.9", "-0.1", "0", "0.09", "0.1", "1", "9.99", "10"];
    for (const [i, a] of order.entries()) {
      for (const [j, b] of order.entries()) {
        expect([a, b, compareDecimals(a, b)]).toEqual([a, b, Math.sign(i - j) as -1 | 0 | 1]);
      }
    }
    expect(compareDecimals("-0.00", "0")).toBe(0);
    expect(compareDecimals(`0.${"0".repeat(37)}1`, "0")).toBe(1);
    expect(compareDecimals(`-${"9".repeat(39)}`, `-${"9".repeat(38)}8`)).toBe(-1);
  });

  test("are at most 40 characters", () => {
    expect(isDecimal(`-${"1".repeat(39)}`)).toBe(true);
    expect(isDecimal("1".repeat(41))).toBe(false);
  });
});

describe("strings and paths", () => {
  test("lengths count code points", () => {
    expect(hasLength("😀😀", 2, 2)).toBe(true);
    expect(hasLength("😀", 2, 4)).toBe(false);
    expect(hasLength("aaa", 1, 2)).toBe(false);
  });

  test("parent directories are bounded", () => {
    expect(parents("a/b/c")).toEqual(["a", "a/b"]);
    expect(parents("a/".repeat(30_000))).toHaveLength(8);
    expect(parents(`${"a".repeat(300)}/b`)).toEqual([]);
    expect(withinPathLimits("a/b/c/d/e/f/g/h")).toBe(true);
    expect(withinPathLimits("a/b/c/d/e/f/g/h/i")).toBe(false);
  });
});

test("the license list is SPDX 3.29.0 without deprecated identifiers", () => {
  expect(spdxLicenses.size).toBe(708);
  expect(spdxLicenses.has("GPL-3.0-only")).toBe(true);
  expect(spdxLicenses.has("GPL-3.0")).toBe(false);
});

test("the test ZIP writer writes Deflate streams that zlib reads", () => {
  const data = Buffer.concat([
    Buffer.from(Array.from({ length: 70_000 }, (_, i) => (i * 7) % 256)),
    Buffer.alloc(1000, 0xff),
  ]);
  for (const input of [data, Buffer.alloc(0), Buffer.alloc(259), Buffer.alloc(517, 200)]) {
    expect(inflateRawSync(compress(input)).equals(input)).toBe(true);
    expect(inflateRawSync(store(input)).equals(input)).toBe(true);
  }
});
