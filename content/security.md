---
title: Security considerations
---

A package comes from someone the reader may have no reason to trust. The format limits what it can do: it has a [fixed set of files](./package.md#files), [restricted paths](./package.md#paths), [no links or special files](./package.md#entry-types), [bounded sizes](./package.md#limits), a [narrow ZIP profile](./archive.md), a [closed list of media types](./media.md#media-types), and [no raw HTML](./text.md#markdown).

## Requirements

**SEC-1** An implementation MUST NOT execute anything a package contains, including code blocks, formulas, strings, extension data, and data embedded in media files.

**SEC-2** An implementation MUST NOT make a network request because of a package's contents, other than [opening a link the user chose](./text.md#markdown). This includes link previews and fetching extension URIs or schemas.

**SEC-3** A reader that displays package strings in HTML or another markup language MUST escape them so that they cannot add markup or script.

## Guidance

This section is non-normative.

- Validate an untrusted package as an archive, or in a directory that nothing else can write to: a directory that changes while it is read can evade [checks](./package.md#entry-types).
- Apply the limits while reading, not after: declared sizes can be false, and a small archive can expand into a large amount of data.
- The content checks on media do not make a file safe to decode. Use maintained decoders and treat their input as hostile.
- Markdown and Unicode parsers can be slow or deeply recursive on crafted input. Bound them.
- Text can mislead: a link label need not match its destination, and look-alike or bidirectional control characters can disguise it. Show destinations before opening them.
- Software that gives package text to a language model should treat it as data, not as instructions.
- A valid package is not necessarily accurate, lawful, or appropriate. Validity says nothing about who wrote it, and the format has no signatures.
- Answer keys are readable by anyone who has the package. Do not use it to deliver examinations whose answers must stay secret.
