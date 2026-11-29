import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import Ajv from "ajv/dist/2020";

import contentSchema from "../schemas/0.1/content.json";
import manifestSchema from "../schemas/0.1/manifest.json";
import { scan } from "../validator/json";
import { validate, type Report } from "../validator/index";
import suite from "./cases.json";
import { onDemand } from "./cases/on-demand";
import { generate, generateOnDemand } from "./generate";
import { zip } from "./zip";

interface Case {
  path: string;
  verdict: string;
  requirements?: string[];
  reason?: string;
}
const cases: Case[] = suite.cases;

const root = import.meta.dir;
let temporary: string;

beforeAll(async () => {
  temporary = await mkdtemp(join(tmpdir(), "braivo-"));
  await generateOnDemand(join(temporary, "on-demand"));
});
afterAll(() => rm(temporary, { recursive: true, force: true }));

const locate = (path: string) =>
  path.startsWith("on-demand/") ? join(temporary, path) : join(root, path);

const files = (directory: string) =>
  Array.fromAsync(new Bun.Glob("**/*").scan({ cwd: directory, dot: true }));

async function expectVerdict(path: string, expected: Case) {
  const report = await validate(path);
  const found = report.verdict === "invalid" ? report.errors.map((error) => error.id) : [];
  expect({ verdict: report.verdict, found }).toEqual({
    verdict: expected.verdict as Report["verdict"],
    found: expected.verdict === "invalid" ? expect.arrayContaining([expect.any(String)]) : [],
  });
  // Stricter than conformance asks: nothing is reported that the package does not violate.
  expect(found.filter((id) => !expected.requirements!.includes(id))).toEqual([]);
  if (report.verdict === "unsupported") expect(report.reason as string).toBe(expected.reason!);
}

describe("cases", () => {
  for (const expected of cases) {
    test(expected.path, () => expectVerdict(locate(expected.path), expected));
  }
});

describe("directory cases keep their verdict as archives", () => {
  const directories = cases.filter(
    ({ path }) => !path.startsWith("on-demand/") && !/\.(braivo|zip)$/.test(path),
  );
  for (const expected of directories) {
    test(expected.path, async () => {
      const directory = locate(expected.path);
      const entries = await Promise.all(
        (await files(directory)).sort().map(async (name) => ({
          name: Buffer.from(name).toString("latin1"),
          data: Buffer.from(await Bun.file(join(directory, name)).arrayBuffer()),
          deflate: true,
        })),
      );
      const archive = join(temporary, `${expected.path.replaceAll("/", "-")}.braivo`);
      await Bun.write(archive, zip(entries));
      await expectVerdict(archive, expected);
    });
  }
});

describe("the suite", () => {
  test("lists exactly the cases there are", async () => {
    const committed = await Promise.all(
      ["packages", "generated"].map(async (parent) => {
        const found = await files(join(root, parent));
        return new Set(found.map((file) => `${parent}/${file.split("/")[0]}`));
      }),
    );
    const present = [
      ...committed.flatMap((set) => [...set]),
      ...Object.keys(onDemand).map((name) => `on-demand/${name}`),
    ];
    expect(cases.map(({ path }) => path).sort()).toEqual(present.sort());
  });

  test("commits what the generator writes", async () => {
    const fresh = join(temporary, "generated");
    await generate(fresh);
    const committed = join(root, "generated");
    const names = (await files(fresh)).sort();
    expect((await files(committed)).sort()).toEqual(names);
    for (const name of names) {
      const [a, b] = await Promise.all(
        [fresh, committed].map((at) => Bun.file(join(at, name)).bytes()),
      );
      expect({ name, same: Buffer.from(a!).equals(b!) }).toEqual({ name, same: true });
    }
  });

  test("accounts for every requirement of the specification", async () => {
    const content = join(root, "../content");
    const pages = await Promise.all(
      (await files(content)).map((page) => Bun.file(join(content, page)).text()),
    );
    const defined = pages.flatMap((page) =>
      [...page.matchAll(/\*\*([A-Z]+-\d+)\*\*/g)].map((match) => match[1]!),
    );
    expect(defined.length).toBeGreaterThan(100);
    const cited = new Set(cases.flatMap((c) => (c.verdict === "invalid" ? c.requirements! : [])));
    const untested = suite.untested.map((entry) => entry.requirement);

    expect([...cited, ...untested].sort()).toEqual([...new Set(defined)].sort());
    const paths = new Set(cases.map(({ path }) => path));
    const referenced = suite.untested.flatMap((entry) => entry.exercisedBy ?? []);
    expect(referenced.filter((path) => !paths.has(path))).toEqual([]);
  });
});

/**
 * The schemas express part of the specification. Wherever they should, they must
 * agree with the cases: this is what catches a schema that drifts from the text.
 */
describe("the schemas", () => {
  const ajv = new Ajv({ allErrors: true, strictTypes: false, strictRequired: false });
  const schemas = {
    "manifest.json": ajv.compile(manifestSchema),
    "content.json": ajv.compile(contentSchema),
  };

  /** Rules that a schema states, at least in part. */
  const EXPRESSED = new Set(
    `JSON-2 JSON-7 MAN-1 MAN-2 MAN-3 MAN-4 MAN-5 MAN-7 MAN-8 MAN-11 CNT-1 CNT-2 CNT-4 CNT-5 CNT-6
    CNT-10 ACT-1 ACT-3 ACT-7 ACT-10 ACT-11 TXT-2 TXT-3 TXT-4 MED-1 MED-6 MED-9 MED-10 EXT-1
    EXT-2`.split(/\s+/),
  );
  /** Cases of such rules that need more than one document, or more than a schema can say. */
  const BEYOND = new Set([
    // Path lengths and device names (PKG-6, PKG-7).
    "packages/man-7-path-device",
    // LANG-1 beyond the overall shape of a tag.
    "packages/lang-1-extlang-four",
    "packages/lang-1-script-twice",
    "packages/lang-1-empty-extension",
    "packages/lang-1-repeated-variant",
    "packages/lang-1-repeated-variant-case",
    "packages/lang-1-repeated-singleton",
    "packages/lang-1-x-alone",
  ]);

  /** Whether the documents of a package pass; nothing if one cannot be parsed. */
  async function passes(path: string): Promise<boolean | undefined> {
    let result = true;
    for (const [name, schema] of Object.entries(schemas)) {
      const file = Bun.file(join(root, path, name));
      if (!(await file.exists())) return;
      const text = await file.text();
      if (scan(text).length > 0) return;
      result = schema(JSON.parse(text)) && result;
    }
    return result;
  }

  const directories = cases.filter(({ path }) => /^(packages|generated)\/[^.]+$/.test(path));
  for (const { path, verdict, requirements } of directories) {
    if (verdict === "unsupported") continue;
    const expressed = verdict === "invalid" && requirements!.some((id) => EXPRESSED.has(id));
    // A violation of other rules says nothing about what the schemas should do.
    if (verdict === "invalid" && !expressed) continue;
    const rejects = expressed && !BEYOND.has(path);
    test(`${rejects ? "reject" : "accept"} ${path}`, async () => {
      const result = await passes(path);
      if (result !== undefined) expect(result).toBe(!rejects);
    });
  }
});
