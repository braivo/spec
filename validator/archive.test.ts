/** Archives that exercise the reader beyond what small committed cases can. */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { deflateRawSync } from "node:zlib";

import { content, json, manifest } from "../conformance/base";
import { mp3Frame } from "../conformance/media";
import { zip, type Entry } from "../conformance/zip";
import { openArchive } from "./archive";
import { validate } from "./index";
import { LIMITS } from "./limits";
import { Findings } from "./report";

let root: string;
beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), "braivo-"));
});
afterAll(() => rm(root, { recursive: true, force: true }));

async function judge(name: string, bytes: Buffer) {
  await Bun.write(join(root, name), bytes);
  const report = await validate(join(root, name));
  return report.verdict === "invalid" ? report.errors.map(({ id }) => id) : report.verdict;
}

/** Large enough to span many read and inflate steps, and poorly compressible. */
const asset = Buffer.concat([
  mp3Frame,
  Buffer.from(new Uint32Array(300_000).map((_, i) => Math.imul(i, 0x9e3779b1)).buffer),
  Buffer.alloc(3_000_000),
]);

const entries = (change: Partial<Entry>): Entry[] => [
  {
    name: "manifest.json",
    data: json(manifest({ assets: { "assets/a.mp3": "audio/mpeg" } })),
  },
  { name: "content.json", data: json(content()), deflate: deflateRawSync },
  { name: "assets/a.mp3", data: asset, deflate: deflateRawSync, ...change },
];

test("reads what zlib compresses", async () => {
  expect(await judge("zlib.braivo", zip(entries({})))).toBe("valid");
});

test("detects bytes after a long Deflate stream, however they are split", async () => {
  for (const extra of [1, 20_000]) {
    const deflate = (data: Buffer) => Buffer.concat([deflateRawSync(data), Buffer.alloc(extra)]);
    expect(await judge(`after-${extra}.braivo`, zip(entries({ deflate })))).toEqual(["ZIP-15"]);
  }
  // A stream that ends exactly where a read step does, with more after it.
  const step = 16 * 1024;
  const padded = (data: Buffer) => {
    // Uncompressed blocks: 5 bytes of overhead make the stream one step long.
    const head = Buffer.from([1, 0, 0, 0, 0]);
    head.writeUInt16LE(data.length, 1);
    head.writeUInt16LE(data.length ^ 0xffff, 3);
    return Buffer.concat([head, data, Buffer.alloc(100)]);
  };
  const data = Buffer.concat([mp3Frame, Buffer.alloc(step - 5 - mp3Frame.length)]);
  expect(await judge("step.braivo", zip(entries({ data, deflate: padded })))).toEqual(["ZIP-15"]);
});

test("stops decompressing once the output exceeds the declared size", async () => {
  // Blocks of data, then, far into the stream, one that is not Deflate.
  const block = Buffer.alloc(5 + 0xffff);
  block.writeUInt16LE(0xffff, 1);
  const stream = Buffer.concat([...Array<Buffer>(40).fill(block), Buffer.from([0x07])]);

  const read = async (size: number) => {
    const path = join(root, `declared-${size}.braivo`);
    await Bun.write(path, zip([{ name: "a", deflate: () => stream, both: { size, crc: 0 } }]));
    const source = await openArchive(path, new Findings());
    let passed = 0;
    const fault = await source.files.get("a")!.read(LIMITS.total, (chunk) => {
      passed += chunk.length;
    });
    await source.close();
    return { fault, passed };
  };

  // The fault found is the excess: the broken block is never reached.
  expect(await read(10)).toMatchObject({
    fault: { message: expect.stringContaining("longer than") },
    passed: 0,
  });
  expect(await read(40 * 0xffff)).toMatchObject({
    fault: { message: expect.stringContaining("does not decompress") },
  });
});

test("handles as many entries as a ZIP can hold", async () => {
  const many = Array.from({ length: 65_534 }, (_, i) => ({ name: `a${i}` }));
  expect(await judge("many.braivo", zip(many))).toEqual(["LIM-1"]);
});

/** An archive whose central directory is one header, repeated with these names. */
function headers(names: Iterable<string>, counted: number): Buffer {
  const list = Array.from(names, (name) => {
    const header = Buffer.alloc(46 + name.length);
    header.writeUInt32LE(0x02014b50, 0);
    header.writeUInt16LE(10, 6);
    header.writeUInt16LE(name.length, 28);
    header.write(name, 46, "latin1");
    return header;
  });
  const directory = Buffer.concat(list);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(counted, 8);
  end.writeUInt16LE(counted, 10);
  end.writeUInt32LE(directory.length, 12);
  return Buffer.concat([directory, end]);
}

describe("stops reading a central directory of 300,000 headers", () => {
  const repeated = Array<string>(300_000).fill("a");
  const cases = [
    ["at the first header beyond the count", repeated, 1, "ZIP-4"],
    ["at the first repeated name, whatever the count", repeated, 0xfffe, "PKG-8"],
    ["at LIM-1", repeated.map((_, i) => `a${i}`), 0xfffe, "LIM-1"],
  ] as const;
  for (const [title, names, counted, id] of cases) {
    test(title, async () => {
      const path = join(root, `${id}.braivo`);
      await Bun.write(path, headers(names, counted));
      // Nothing omitted: the headers that follow were not examined.
      expect(await validate(path)).toMatchObject({ errors: [{ id }], omitted: 0 });
    });
  }
});

test("bounds the work a name of many segments can cause", async () => {
  const name = "a/".repeat(32_000) + "a";
  expect(await judge("deep.braivo", zip([{ name }]))).toEqual(["PKG-7"]);
});

test("survives damage to any byte", async () => {
  const original = zip([
    { name: "assets/", data: "" },
    { name: "manifest.json", data: json(manifest()), deflate: true },
    { name: "content.json", data: json(content()), descriptor: "signed" },
  ]);
  const path = join(root, "damaged.braivo");
  for (let at = 0; at < original.length; at++) {
    for (const value of [0x00, 0xff, original[at]! ^ 0x08]) {
      const bytes = Buffer.from(original);
      bytes[at] = value;
      await Bun.write(path, bytes);
      // Any verdict will do; an error that escapes would fail the test.
      await validate(path);
    }
    await Bun.write(path, original.subarray(0, at));
    expect((await validate(path)).verdict).toBe("invalid");
  }
}, 30_000);
