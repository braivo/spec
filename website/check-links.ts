import { existsSync } from "node:fs";
import { join } from "node:path";

import { REPO, SITE } from "./lib/site";

interface Page {
  ids: Set<string>;
  links: string[];
}

const named: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

// HTMLRewriter returns attribute values as written.
const unescapeHtml = (value: string) =>
  value.replace(/&(?:#x([\da-f]+)|#(\d+)|(amp|lt|gt|quot|apos));/gi, (_, hex, decimal, name) =>
    name ? named[name.toLowerCase()]! : String.fromCodePoint(Number(hex ? `0x${hex}` : decimal)),
  );

function decode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/**
 * The files Git would publish from `repo`, and their directories, spelled as Git
 * spells them: the file system may ignore case, and holds ignored files.
 */
function published(repo: string): { files: Set<string>; directories: Set<string> } {
  const git = Bun.spawnSync(
    ["git", "ls-files", "-z", "--cached", "--others", "--exclude-standard"],
    { cwd: repo },
  );
  if (!git.success) throw new Error(`git ls-files failed: ${git.stderr.toString()}`);

  const files = new Set<string>();
  const directories = new Set([""]);
  for (const file of git.stdout.toString().split("\0")) {
    // A deleted file stays listed until the deletion is staged.
    if (!file || !existsSync(join(repo, file))) continue;
    files.add(file);
    for (let end = file.indexOf("/"); end >= 0; end = file.indexOf("/", end + 1)) {
      directories.add(file.slice(0, end));
    }
  }
  return { files, directories };
}

/** The built file Cloudflare serves for `path`, directly or after a redirect. */
function served(files: Set<string>, path: string): string | undefined {
  if (files.has(path)) return path;
  // `html_handling` in wrangler.jsonc redirects these spellings to the page.
  const page = path.replace(/\/$/, "").replace(/(^|\/)index(\.html)?$|\.html$/, "");
  const candidates = page ? [`${page}.html`, `${page}/index.html`] : ["index.html"];
  return candidates.find((file) => files.has(file));
}

function parse(html: string): Page {
  const page: Page = { ids: new Set(), links: [] };
  new HTMLRewriter()
    .on("*", {
      element(element) {
        const id = element.getAttribute("id");
        if (id !== null) page.ids.add(unescapeHtml(id));
        for (const name of ["href", "src"]) {
          const link = element.getAttribute(name);
          if (link !== null) page.links.push(unescapeHtml(link));
        }
      },
    })
    .transform(html);
  return page;
}

/**
 * Checks every link in the built site that this repository can answer for: to
 * the site's own pages, files, and anchors, and to files on GitHub's `main`,
 * which the working tree of `repo` must have to publish. Other links are not
 * requested. Returns one message per broken link.
 */
export async function checkLinks(dist: string, repo: string): Promise<string[]> {
  if (!existsSync(dist)) return [`${dist}: no build to check`];
  const files = new Set(await Array.fromAsync(new Bun.Glob("**/*").scan({ cwd: dist })));
  const pages = new Map<string, Page>();
  for (const file of [...files].filter((file) => file.endsWith(".html")).sort()) {
    pages.set(file, parse(await Bun.file(join(dist, file)).text()));
  }
  if (pages.size === 0) return [`${dist}: no pages to check`];

  const source = published(repo);

  function problem(url: URL): string | undefined {
    const inRepo = [`${REPO}/blob/main/`, `${REPO}/tree/main/`].find((prefix) =>
      url.href.startsWith(prefix),
    );
    if (inRepo) {
      const path = decode(url.href.slice(inRepo.length).replace(/[?#].*/s, ""));
      const directory = source.directories.has(path.replace(/\/$/, ""));
      return directory || source.files.has(path) ? undefined : "no such file in the repository";
    }
    if (url.origin !== SITE) return;

    const target = served(files, decode(url.pathname.slice(1)));
    if (!target) return "no such page or file";
    const page = pages.get(target);
    const anchor = decode(url.hash.slice(1));
    if (page && anchor && !page.ids.has(anchor)) return "no such anchor";
  }

  const problems = new Set<string>();
  for (const [file, { links }] of pages) {
    // The URL the page is served at, against which its relative links resolve.
    const base = new URL(file.replace(/(^|\/)index\.html$|\.html$/, ""), `${SITE}/`);
    for (const link of links) {
      const url = URL.parse(link, base);
      const found = url ? problem(url) : "not a valid URL";
      if (found) problems.add(`${file}: ${link} (${found})`);
    }
  }
  return [...problems];
}

if (import.meta.main) {
  const problems = await checkLinks("dist", ".");
  if (problems.length > 0) {
    console.error(`Broken links:\n  ${problems.join("\n  ")}`);
    process.exit(1);
  }
  console.log("Links OK");
}
