import { getCollection } from "astro:content";
import { structure } from "fumadocs-core/mdx-plugins/remark-structure";
import { loader } from "fumadocs-core/source";

import { SPEC_PATH } from "./site";

const pages = await getCollection("pages");
const meta = await getCollection("meta");

/**
 * The page tree over `content/`. Pages are plain Markdown, rendered by Astro, as
 * `@fumadocs/astro` loads MDX only (docs/adr/0001-website.md).
 */
export const source = loader({
  baseUrl: SPEC_PATH,
  source: {
    files: [
      ...pages.map((entry) => ({
        type: "page" as const,
        path: entry.id,
        data: {
          ...entry.data,
          entry,
          // What search indexes.
          structuredData: structure(entry.body ?? ""),
        },
      })),
      ...meta.map((entry) => ({ type: "meta" as const, path: entry.id, data: entry.data })),
    ],
  },
});
