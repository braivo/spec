import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdtemp, rm, utimes } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { content, json, manifest } from "../conformance/base";
import { zip, type Options } from "../conformance/zip";
import { openArchive } from "./archive";
import { Findings } from "./report";
import { judge } from "./verdict";

let root: string;
beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), "braivo-"));
});
afterAll(() => rm(root, { recursive: true, force: true }));

describe("an archive whose modification time changes before it is closed", () => {
  async function touched(name: string, options: Options = {}) {
    const path = join(root, name);
    await Bun.write(
      path,
      zip(
        [
          { name: "manifest.json", data: json(manifest()) },
          { name: "content.json", data: json(content()) },
        ],
        options,
      ),
    );
    const findings = new Findings();
    return judge(findings, async () => {
      const source = await openArchive(path, findings);
      await utimes(path, new Date(0), new Date(0));
      await source.close();
    });
  }

  test("gets no judgment if nothing was wrong with it", async () => {
    expect(await touched("sound.braivo")).toMatchObject({
      verdict: "unsupported",
      reason: "limits",
      message: expect.stringContaining("changed"),
    });
  });

  test("stays invalid if a violation was established", async () => {
    expect(await touched("broken.braivo", { prefix: Buffer.alloc(1) })).toMatchObject({
      verdict: "invalid",
      errors: [{ id: "ZIP-4" }],
    });
  });
});
