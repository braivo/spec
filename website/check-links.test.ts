import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { checkLinks } from "./check-links";

let root: string;

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "links-"));
  Bun.spawnSync(["git", "init", "--quiet"], { cwd: root });
});
afterEach(() => rm(root, { recursive: true }));

async function check(files: Record<string, string>) {
  for (const [path, body] of Object.entries(files)) await Bun.write(join(root, path), body);
  return checkLinks(join(root, "dist"), root);
}

const links = (...urls: string[]) => urls.map((url) => `<a href="${url}">x</a>`).join("");

test("accepts links that resolve", async () => {
  const problems = await check({
    ".gitignore": "dist/\n",
    "README.md": "",
    "examples/a/manifest.json": "{}",
    "dist/index.html": links(
      "/",
      "/spec",
      "/spec/#caf%C3%A9",
      "/spec.html#caf%C3%A9",
      "/spec/index.html#caf%C3%A9",
      "/index.html",
      "spec#caf%C3%A9",
      "/spec?q=1#a&amp;b",
      "https://braivo.org/spec/page#top",
      "/schema/0.1/a.schema.json",
      "https://example.org/missing",
      "mailto:a@example.org",
      "https://github.com/braivo/spec",
      "https://github.com/braivo/spec/blob/main/README.md#x",
      "https://github.com/braivo/spec/tree/main/examples/a",
    ),
    "dist/spec.html": `<h2 id="café">x</h2><h2 id="a&#x26;b">x</h2>${links("#café", "spec/page")}`,
    "dist/spec/page.html": `<h2 id="top">x</h2>${links("page#top", "../spec")}`,
    "dist/schema/0.1/a.schema.json": "{}",
  });
  expect(problems).toEqual([]);
});

test("reports broken pages, anchors, assets, and repository files", async () => {
  const problems = await check({
    ".gitignore": "dist/\nlocal/\n",
    "README.md": "",
    "local/notes.md": "",
    "dist/index.html": links(
      "/missing",
      "/spec#missing",
      "#missing",
      "manifest.md",
      "/spec/#missing",
      "/favicon.svg/",
      "https://braivo.org/schema/0.1/missing.json",
      "https://github.com/braivo/spec/blob/main/missing.md",
      "https://github.com/braivo/spec/blob/main/readme.md",
      "https://github.com/braivo/spec/blob/main/local/notes.md",
      "https://github.com/braivo/spec/blob/main/README.md/",
    ),
    "dist/spec.html": `<img src="/missing.png">`,
    "dist/favicon.svg": "",
  });
  expect(problems).toEqual([
    "index.html: /missing (no such page or file)",
    "index.html: /spec#missing (no such anchor)",
    "index.html: #missing (no such anchor)",
    "index.html: manifest.md (no such page or file)",
    "index.html: /spec/#missing (no such anchor)",
    "index.html: /favicon.svg/ (no such page or file)",
    "index.html: https://braivo.org/schema/0.1/missing.json (no such page or file)",
    ...["missing.md", "readme.md", "local/notes.md", "README.md/"].map(
      (path) =>
        `index.html: https://github.com/braivo/spec/blob/main/${path} (no such file in the repository)`,
    ),
    "spec.html: /missing.png (no such page or file)",
  ]);
});

test("fails without a build", async () => {
  expect(await check({})).toHaveLength(1);
});
