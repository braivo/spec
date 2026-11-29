# 0009: A validator that reads packages itself, and a suite any implementation can run

Status: accepted (2026-11-29)

## Context

Draft 0.1 needs a validator, and tests that other implementations can use. Packages are hostile input, and diagnostics must name requirements.

## Decision

- `validator/` is one function, `validate(path)`, and a command line. It is not published, and it does not read or import content.
- Rules are written in code, each reporting its requirement ID. The JSON Schemas are not run: tests run them, with Ajv, over the conformance packages, so that schemas and validator cannot drift apart unnoticed.
- The ZIP profile and the JSON text rules have their own parsers. Archives are read by range, never extracted. The central directory is read in blocks, and reading stops at a surplus header, a repeated or colliding path, or LIM-1, so its claims bound nothing and cost little.
- A violation that is established stands when a limit, a resource, or a noticed change then stops the check (CNF-8, PKG-12).
- One runtime dependency: `commonmark`, the reference implementation of CommonMark 0.31.2, for TXT-7. The SPDX identifiers are bundled as a generated list.
- One limit of its own: text that needs parsing as Markdown, since crafted input takes the parser quadratic time. Beyond it, a package with no violation is unsupported.
- Directories are read by path, with no native code. Guaranteed while nothing else writes to the directory: no link or special file in it is opened or listed, no entry past LIM-1 is examined, and no file is opened before all names and types pass. Against concurrent changes there is detection only: a file must have the identity, size, and time it was listed with before its data is used, and a directory the same identity after its entries are examined.
- `conformance/cases.json` states expectations apart from any implementation. Text cases are committed as files; binary ones are generated and committed; huge ones and special file trees are generated on demand. The generator's ZIP writer and Deflate encoder depend on no library version.

## Alternatives rejected

- Mapping JSON Schema errors to requirement IDs: conditional schemas report cascades, and more than half of the requirements need code anyway.
- A ZIP library: it resolves or hides what the profile forbids.
- `JSON.parse` alone: it cannot see duplicate names, depth, or a byte order mark.
- A time limit on Markdown: the verdict would depend on the machine.
- Fixtures as test code: other implementations could not use them.
- Descriptor-relative traversal through native code: a build step and a second file system backend for a form that need not carry untrusted input.
- Reporting directories as unsupported: they are how packages are authored.

## Consequences

- PKG-12's recommendations are only partly met. Bun reads one directory's whole listing before the first name, so listing memory is unbounded.
- A directory swapped for a link is followed until the change is detected, and not detected if swapped back in time. Files added during a check go unnoticed. Untrusted packages belong in archives, or in directories nothing else writes to.
- Verdicts on NFC equality follow the runtime's Unicode version.
