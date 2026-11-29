import { posix, relative } from "node:path";
import { fileURLToPath } from "node:url";

import { getSlugs } from "fumadocs-core/source";

import { REPO, SPEC_PATH } from "./site";

// `encodeURI` would let a `#` or `?` in a file name end the path.
const encodePath = (path: string) => path.split("/").map(encodeURIComponent).join("/");

/**
 * Maps a relative link, which resolves between files as on GitHub, to the URL
 * that serves its target. `file` is the linking file's path in the repository,
 * with either separator.
 * Anything it cannot map is returned unchanged, for the link check to judge.
 * It never throws: Astro only logs a rendering error, and the build passes.
 */
export function rewriteLink(url: string, file: string): string {
  // Empty, a fragment, a query, root-relative, or with a scheme.
  if (/^($|[#?/]|[a-z][a-z\d+.-]*:)/i.test(url)) return url;

  const [, path = "", suffix = ""] = /^([^?#]*)(.*)$/s.exec(url) ?? [];
  let target: string;
  try {
    target = posix.join(posix.dirname(file.replaceAll("\\", "/")), decodeURIComponent(path));
  } catch {
    return url; // A malformed percent escape.
  }
  if (target === ".." || target.startsWith("../")) return url;

  if (target.startsWith("content/") && target.endsWith(".md")) {
    // Encoded as Fumadocs encodes page URLs.
    return [SPEC_PATH, ...getSlugs(target.slice("content/".length))].join("/") + suffix;
  }

  const schema = /^schemas\/([^/]+\/[^/]+\.json)$/.exec(target);
  if (schema) return `/schema/${encodePath(schema[1]!)}${suffix}`;

  // The site does not publish the rest of the repository.
  return `${REPO}/blob/main/${encodePath(target)}${suffix}`;
}

/**
 * A page's Astro route parameter. Fumadocs encodes slugs for URLs, while Astro
 * matches and names files by the decoded path.
 */
export const routeSlug = (slugs: string[]) => slugs.map(decodeURI).join("/") || undefined;

interface LinkNode {
  readonly url: string;
}

interface LinkContext<N> {
  readonly fileURL: URL | undefined;
  setProperty(node: N, key: "url", value: string): void;
}

const IMAGE = /\.(avif|gif|jpe?g|png|svg|tiff?|webp)([?#]|$)/i;

function visit<N extends LinkNode>(node: N, context: LinkContext<N>): void {
  if (!context.fileURL) return;
  const file = relative(process.cwd(), fileURLToPath(context.fileURL));
  const url = rewriteLink(node.url, file);
  if (url !== node.url) context.setProperty(node, "url", url);
}

// A definition may belong to an image, which Astro bundles from its relative path.
function visitDefinition<N extends LinkNode>(node: N, context: LinkContext<N>): void {
  if (!IMAGE.test(node.url)) visit(node, context);
}

/** A Sätteri plugin applying `rewriteLink` to inline and reference-style links. */
export const markdownLinks = { name: "markdown-links", link: visit, definition: visitDefinition };
