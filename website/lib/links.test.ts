import { describe, expect, test } from "bun:test";

import { markdownLinks, routeSlug, rewriteLink } from "./links";

describe("rewriteLink", () => {
  test.each([
    // Pages.
    ["content/index.md", "./manifest.md", "/spec/manifest"],
    ["content/index.md", "manifest.md#fields", "/spec/manifest#fields"],
    ["content/a/b.md", "../manifest.md?x#y", "/spec/manifest?x#y"],
    ["content/a/b.md", "./c.md", "/spec/a/c"],
    ["content/a/b.md", "../index.md", "/spec"],
    ["content/index.md", "a/index.md#top", "/spec/a#top"],
    ["content/index.md", "./na%C3%AFve.md", "/spec/na%C3%AFve"],
    // Schemas are served by the site.
    [
      "content/a/b.md",
      "../../schemas/0.1/manifest.schema.json",
      "/schema/0.1/manifest.schema.json",
    ],
    // The rest of the repository, other than pages, is on GitHub.
    [
      "content/index.md",
      "./diagram.svg",
      "https://github.com/braivo/spec/blob/main/content/diagram.svg",
    ],
    [
      "content/index.md",
      "../examples/notes%23one%3F.txt#top",
      "https://github.com/braivo/spec/blob/main/examples/notes%23one%3F.txt#top",
    ],
    ["content\\a\\b.md", "./c.md", "/spec/a/c"],
    ["content/index.md", "../examples/", "https://github.com/braivo/spec/blob/main/examples/"],
    [
      "content/index.md",
      "../LICENSE.md#text",
      "https://github.com/braivo/spec/blob/main/LICENSE.md#text",
    ],
    [
      "content/index.md",
      "../schemas/README.md",
      "https://github.com/braivo/spec/blob/main/schemas/README.md",
    ],
  ])("%s: %s", (file, url, expected) => {
    expect(rewriteLink(url, file)).toBe(expected);
  });

  test.each([
    "",
    "#fields",
    "?q",
    "/spec",
    "//example.org/a.md",
    "https://example.org/a.md",
    "mailto:a@example.org",
    "../../outside.md",
    "./%.md",
  ])("leaves %p unchanged", (url) => {
    expect(rewriteLink(url, "content/index.md")).toBe(url);
  });
});

function visited(kind: "link" | "definition", url: string) {
  const node = { url };
  markdownLinks[kind](node, {
    fileURL: new URL("content/a/b.md", Bun.pathToFileURL(`${process.cwd()}/`)),
    setProperty: (target: typeof node, _, value) => {
      target.url = value;
    },
  });
  return node.url;
}

test("the plugin resolves links against the file being rendered", () => {
  expect(visited("link", "./manifest.md")).toBe("/spec/a/manifest");
  expect(visited("definition", "./manifest.md")).toBe("/spec/a/manifest");
});

test("the plugin leaves an image's definition to Astro", () => {
  expect(visited("definition", "./diagram.svg")).toBe("./diagram.svg");
  expect(visited("definition", "../../examples/a/assets/b.PNG")).toBe(
    "../../examples/a/assets/b.PNG",
  );
});

test("routes use decoded slugs", () => {
  expect(routeSlug([])).toBeUndefined();
  expect(routeSlug(["a", "na%C3%AFve%20page"])).toBe("a/naïve page");
});
