# Braivo Spec

An open, extensible format for portable learning content. Any application can implement it: nothing in it may depend on, or assume, the Braivo platform.

## Design

- Add to the core only what a concrete use case needs and independent implementations must agree on. Specialized needs are extensions.
- Reuse an established standard before defining a convention.
- The format describes content, not how it is taught, graded, scheduled, or displayed, and favors no programming language.
- For anything optional, unknown, or invalid, say what a conforming implementation does.

## Writing the specification

- Sources are in `content/`: plain Markdown that reads without a website or build step. The site in `website/` renders them.
- Requirements use the BCP 14 keywords (RFC 2119, RFC 8174), in capitals. Mark examples and rationale as non-normative.
- One term per concept; each rule stated in one place.
- A change to a rule updates the text, schemas, examples, and conformance fixtures together. Each testable requirement has a fixture. Where they disagree, the text governs, and the disagreement is a bug.

## Versioning

- Published versions and their schema identifiers never change; corrections ship as a new version.
- Before 1.0, prefer the better design to compatibility. From 1.0, a breaking change needs a new major version.
- Record significant design decisions, with rationale, in `docs/adr/`.

## Tooling

- Bun and TypeScript, with few dependencies and deterministic output.
- Run `bun run check` before finishing a change. For a site change, also look at the rendered page.
- `bun run deploy` publishes to braivo.org: ask the maintainer first.
