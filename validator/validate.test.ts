import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { chmod, mkdtemp, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { content, json, manifest } from "../conformance/base";
import { writeFiles } from "../conformance/generate";
import { zip } from "../conformance/zip";
import { openDirectory } from "./directory";
import { validate, type Report } from "./index";
import { Findings } from "./report";

let root: string;
beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), "braivo-"));
});
afterAll(() => rm(root, { recursive: true, force: true }));

const DOCUMENTS = { "manifest.json": json(manifest()), "content.json": json(content()) };

async function directory(name: string, files: Record<string, string | Buffer> = DOCUMENTS) {
  await writeFiles(join(root, name), files);
  return join(root, name);
}

/** The archive of a directory package's files, with an entry per file. */
async function archive(path: string, name: string): Promise<string> {
  const files = await Array.fromAsync(new Bun.Glob("**/*").scan({ cwd: path, dot: true }));
  const entries = await Promise.all(
    files.sort().map(async (file) => ({
      name: file,
      data: Buffer.from(await Bun.file(join(path, file)).bytes()),
      deflate: true,
    })),
  );
  await Bun.write(join(root, name), zip(entries));
  return join(root, name);
}

const ids = (report: Report) =>
  report.verdict === "invalid" ? report.errors.map(({ id }) => id) : [];

describe("examples", () => {
  const examples = join(import.meta.dir, "../examples");
  const names = [...new Bun.Glob("*/manifest.json").scanSync({ cwd: examples })]
    .map((path) => path.split("/")[0]!)
    .sort();

  test("are the four of the specification", () => {
    expect(names).toEqual(["driving-theory", "italian-vocabulary", "mathematics", "programming"]);
  });

  for (const name of names) {
    test(`${name} is valid, as a directory and as an archive`, async () => {
      const path = join(examples, name);
      const valid = { verdict: "valid" as const, warnings: [] };
      expect(await validate(path)).toEqual(valid);
      expect(await validate(await archive(path, `${name}.braivo`))).toEqual(valid);
    });
  }
});

describe("reports", () => {
  test("name the requirement and where it is violated", async () => {
    const path = await directory("located", {
      ...DOCUMENTS,
      "content.json": json(content({ materials: [{ id: "m", body: { text: "" }, "a/b": 1 }] })),
    });
    expect(await validate(path)).toMatchObject({
      verdict: "invalid",
      omitted: 0,
      errors: [
        { id: "JSON-7", path: "content.json", pointer: "/materials/0/a~1b" },
        { id: "TXT-4", path: "content.json", pointer: "/materials/0/body/text" },
      ],
    });
  });

  test("list every violation of the failing stage, and none of a later one", async () => {
    const path = await directory("stages", {
      "manifest.json": json(manifest({ id: "x", title: "" })),
      "content.json": json(content({ materials: [] })),
      "a.txt": "x",
    });
    expect(ids(await validate(path))).toEqual(["MAN-2", "MAN-3", "PKG-3", "CNT-2"]);
  });

  test("are bounded", async () => {
    const path = await directory("many", {
      ...DOCUMENTS,
      "content.json": JSON.stringify(content({ materials: Array(1500).fill(0) })),
    });
    const report = await validate(path);
    expect(report).toMatchObject({ verdict: "invalid", omitted: 500 });
    expect(ids(report)).toHaveLength(1000);
  });

  test("do not call a package valid that has more Markdown than is searched", async () => {
    // Inert in a code span, and long enough to need parsing 101 times.
    const text = `\`![\`${"a".repeat(19_996)}`;
    const materials = Array.from({ length: 101 }, (_, i) => ({ id: `m${i}`, body: { text } }));
    const within = await directory("markdown-within", {
      ...DOCUMENTS,
      "content.json": json(content({ materials: materials.slice(1) })),
    });
    expect((await validate(within)).verdict).toBe("valid");
    const beyond = await directory("markdown-beyond", {
      ...DOCUMENTS,
      "content.json": json(content({ materials })),
    });
    expect(await validate(beyond)).toMatchObject({ verdict: "unsupported", reason: "limits" });
    // CNF-8: a violation that is found stands.
    const broken = await directory("markdown-broken", {
      ...DOCUMENTS,
      "content.json": json(content({ materials: [...materials, { id: "x" }] })),
    });
    expect(ids(await validate(broken))).toEqual(["CNT-4"]);
  });

  test("warn about unused assets and other archive names", async () => {
    const path = await archive(
      join(import.meta.dir, "../conformance/generated/valid-media"),
      "media.zip",
    );
    expect(await validate(path)).toEqual({
      verdict: "valid",
      warnings: [
        expect.objectContaining({ id: "ZIP-1" }),
        expect.objectContaining({ id: "MED-13", path: "assets/unused.png" }),
      ],
    });
  });
});

/** What the verdicts of the conformance cases cannot show about how a package is read. */
describe("reading", () => {
  const generated = join(import.meta.dir, "../conformance/generated");

  test("checks the data of undeclared archive entries", async () => {
    const report = await validate(join(generated, "zip-15-undeclared-too.braivo"));
    expect(report).toMatchObject({
      errors: [{ id: "PKG-3" }, { id: "ZIP-15", path: "notes.txt" }],
    });
  });

  test("completes the file set checks when a size ends the check", async () => {
    const report = await validate(join(generated, "stage-4-size-before-data.braivo"));
    expect(ids(report)).toEqual(["LIM-3", "PKG-3"]);
  });

  test("reports both faults of an activity without a type", async () => {
    const path = join(import.meta.dir, "../conformance/packages/cnt-5-no-type-other-member");
    expect(ids(await validate(path))).toEqual(["CNT-5", "JSON-7"]);
  });

  test("does not look behind a link to a directory", async () => {
    // Listed, these would break PKG-5 and PKG-10.
    await directory("outside", { "Bad Name": "x" });
    await symlink(join(root, "outside"), join(root, "outside", "again"));
    const path = await directory("linking");
    await symlink(join(root, "outside"), join(path, "assets"));
    expect(await validate(path)).toMatchObject({
      errors: [{ id: "PKG-10", path: "assets" }],
    });
  });

  test("examines no entry of a listing that exceeds LIM-1", async () => {
    // Examined, each of these would break PKG-5.
    const files = Object.fromEntries(Array.from({ length: 1001 }, (_, i) => [`Bad ${i}`, ""]));
    expect(ids(await validate(await directory("crowded", files)))).toEqual(["LIM-1"]);
  });

  test("passes on no byte of a file beyond a limit", async () => {
    const source = await openDirectory(await directory("limited"), new Findings());
    let passed = 0;
    const fault = await source.files.get("content.json")!.read(5, (chunk) => {
      passed += chunk.length;
    });
    expect({ fault, passed }).toEqual({ fault: { kind: "limit" }, passed: 0 });
  });
});

describe("the file system", () => {
  test("is not trusted about a file that changed after it was listed", async () => {
    const path = await directory("changing");
    const source = await openDirectory(path, new Findings());
    await Bun.write(join(path, "content.json"), "{}");
    expect(source.files.get("content.json")!.read(1000, () => {})).rejects.toThrow("changed");
  });

  test("may reach the package root through a link", async () => {
    await directory("target");
    await symlink(join(root, "target"), join(root, "linked"));
    expect((await validate(join(root, "linked"))).verdict).toBe("valid");
  });

  test.skipIf(process.getuid?.() === 0)("that denies access gives no judgment", async () => {
    const path = await directory("denied");
    await chmod(join(path, "content.json"), 0);
    expect(await validate(path)).toMatchObject({ verdict: "unsupported", reason: "limits" });
  });

  test.skipIf(process.getuid?.() === 0)(
    "that denies access does not undo a violation",
    async () => {
      const path = await directory("denied-asset", {
        ...DOCUMENTS,
        "manifest.json": json(manifest({ id: "x" })),
      });
      await chmod(join(path, "content.json"), 0);
      expect(ids(await validate(path))).toEqual(["MAN-2"]);
    },
  );

  test("rejects a path that names no package", async () => {
    expect(validate(join(root, "missing"))).rejects.toThrow("ENOENT");
    expect(validate("/dev/null")).rejects.toThrow("neither a directory nor a file");
  });
});

describe("the command line", () => {
  const cli = (...args: string[]) => {
    const run = Bun.spawnSync(["bun", join(import.meta.dir, "cli.ts"), ...args]);
    return { code: run.exitCode, out: run.stdout.toString(), err: run.stderr.toString() };
  };

  test("exits by verdict", async () => {
    const valid = await directory("cli-valid");
    const invalid = await directory("cli-invalid", { "manifest.json": "{}" });
    const unsupported = await directory("cli-unsupported", {
      "manifest.json": json(manifest({ formatVersion: "9" })),
    });
    expect(cli(valid)).toMatchObject({ code: 0, out: "valid\n" });
    expect(cli(invalid).code).toBe(1);
    expect(cli(invalid).out).toContain("MAN-1  manifest.json#/formatVersion: ");
    expect(cli(unsupported).code).toBe(2);
    expect(cli(unsupported).out).toStartWith("unsupported (format version): ");
    expect(cli(join(root, "missing")).code).toBe(3);
    expect(cli().code).toBe(3);
    expect(cli(valid, valid).code).toBe(3);
    expect(cli("--unknown", valid).code).toBe(3);
    expect(cli("--help").code).toBe(0);
  });

  test("prints the report as JSON", async () => {
    const path = await directory("cli-json", { "manifest.json": "[]" });
    const { code, out } = cli("--json", path);
    expect(code).toBe(1);
    expect(JSON.parse(out)).toEqual(await validate(path));
  });

  test("never writes control characters from a package", async () => {
    // An escape sequence, a C1 control, and a right-to-left override.
    const hostile = "\u001b[2J\u009b‮";
    await Bun.write(
      join(root, "hostile.braivo"),
      zip([{ name: Buffer.from(hostile).toString("latin1"), data: "" }]),
    );
    const members = await directory("hostile-members", {
      "manifest.json": json(manifest({ [hostile]: 1 })),
      "content.json": json(content()),
    });
    for (const path of [join(root, "hostile.braivo"), members]) {
      for (const flags of [[], ["--json"]]) {
        const { code, out } = cli(...flags, path);
        expect(code).toBe(1);
        expect(out).not.toMatch(/[^\P{Cc}\n]|\p{Cf}/u);
      }
      expect(JSON.parse(cli("--json", path).out)).toEqual(await validate(path));
    }
  });
});
