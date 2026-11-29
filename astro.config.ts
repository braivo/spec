import { satteri } from "@astrojs/markdown-satteri";
import react from "@astrojs/react";
import sitemap from "@astrojs/sitemap";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "astro/config";

import { markdownLinks } from "./website/lib/links";
import { SITE } from "./website/lib/site";

// braivo.org: static files only (docs/adr/0001-website.md). The site's code sits
// in `website/`, apart from the specification it renders, in `content/`.
export default defineConfig({
  site: SITE,
  srcDir: "website",
  publicDir: "website/public",
  // One URL per page, matched by `html_handling` in wrangler.jsonc.
  trailingSlash: "never",
  build: { format: "file" },
  integrations: [react(), sitemap()],
  markdown: {
    // Punctuation stays as written, so heading anchors match GitHub's.
    processor: satteri({
      features: { smartPunctuation: false },
      mdastPlugins: [markdownLinks],
    }),
    // Both themes as CSS variables, which Fumadocs' styles switch between.
    shikiConfig: { themes: { light: "github-light", dark: "github-dark" }, defaultColor: false },
  },
  vite: { plugins: [tailwindcss()] },
});
