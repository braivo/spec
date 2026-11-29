import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { metaSchema, pageSchema } from "fumadocs-core/source/schema";

// An entry's ID is its file path, from which Fumadocs derives URLs and the sidebar.
const files = (pattern: string) =>
  glob({ base: "content", pattern, generateId: ({ entry }) => entry });

export const collections = {
  pages: defineCollection({ loader: files("**/*.md"), schema: pageSchema }),
  meta: defineCollection({ loader: files("**/meta.json"), schema: metaSchema }),
};
