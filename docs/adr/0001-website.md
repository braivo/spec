# 0001: The website is a static Astro and Fumadocs site on Cloudflare

Status: accepted (2026-11-29)

## Context

The specification is published at `braivo.org`. Its sources must read without a website or build step.

## Decision

- Astro builds static files, served by Cloudflare Workers assets without a Worker script.
- Fumadocs (`fumadocs-core`, `fumadocs-ui`) provides navigation, layout, and search, which runs in the browser.
- Sources are plain Markdown in `content/`, rendered by Astro. The site stays in `website/`, so it can be replaced without touching them.
- `/` is a landing page, and `content/` is published under `/spec`.
- The landing page's worked example is derived at build time from the `content.json` block in `content/quick-start.md`, so the two cannot drift. The build fails if the block stops providing what the example needs.
- The landing page is static HTML. Its example is enhanced by a small script, and stays readable without it.
- Pages request nothing from other origins. Fonts are served by the site, with their licenses at `/licenses/fonts.txt`.
- JSON Schemas are served from `schemas/<version>/` at `/schema/<version>/<name>.json`, byte for byte, with no second copy in the repository.
- Links between files are relative, so they work on GitHub. The build rewrites them: pages to their URLs, schemas to `/schema/`, other files to GitHub. Images stay with Astro.
- `bun run check` fails on a link in the built site to a missing page, file, or anchor, or to a file Git would not publish from the working tree. It requests no external URL.
- Smart punctuation is off: text is shown as written, and heading anchors match GitHub's.

## Alternatives rejected

- `@fumadocs/astro`: loads `.mdx` only. MDX would tie the sources to the site and reads `<` and `{` in prose as code.
- Site URLs as links in the sources: they break on GitHub.
- Checking links in the Markdown sources: it would restate how the site assigns URLs and anchors, and miss the site's own links.

## Consequences

- Fumadocs' MDX components are unavailable, and code blocks use Astro's highlighter.
- `tsc` does not type-check `.astro` templates, so they stay thin.
- Links in raw HTML are not rewritten; write them in Markdown.
- The build discards Astro's content cache, which does not notice changes to the rewriting code.
