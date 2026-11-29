# 0005: CommonMark text, inert math, explicit language

Status: accepted (2026-11-29)

## Context

Prose needs light formatting, code, and some mathematics, and one package often mixes languages.

## Decision

- Prose is a `{ "text", "language"? }` object holding CommonMark 0.31.2. Raw HTML is shown literally; images are invalid, since media goes through attachments.
- A link opens only if its destination is explicitly `https://` with a host and parses without a base.
- Mathematics is Unicode in prose. A `math` code fence hints at TeX source and stays a code block. `$` is literal.
- The manifest sets a default language tag; text objects, attachments, and `answerLanguage` override it. Tags follow the RFC 5646 syntax with unique variants and singletons.

## Alternatives rejected

- Optional typesetting: contradicts CommonMark rendering and needs a TeX subset and execution policy. A later profile can define both.
- GitHub's inline math syntax: extra parsing rules on top of CommonMark, with divergent escaping.
- Opening whatever a URL library resolves: `https:example.org` can resolve against the reader's own origin.
- Registry validation of language tags: verdicts would change as the registry does.
- A language per package only: labels an English prompt and its Italian answer alike.
- Translation maps and per-span language markup: deferred until needed.
