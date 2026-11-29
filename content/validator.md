---
title: Validator and conformance tests
---

This page is non-normative. The [specification repository](https://github.com/braivo/spec) holds a validator for draft 0.1 and a suite of test packages. The text governs: where the validator or a test disagrees with it, that is a bug.

## Validator

With [Bun](https://bun.com) installed, in a clone of the repository:

```bash
bun install
bun validator/cli.ts path/to/package          # a directory
bun validator/cli.ts path/to/package.braivo   # an archive
```

It prints the [verdict](./conformance.md#validators), then each violation with its requirement identifier and where it is:

```text
invalid
  error    ACT-5  content.json#/activities/0/answer: must be the identifier of an option
```

| Exit code | Meaning |
| --- | --- |
| 0 | valid |
| 1 | invalid |
| 2 | unsupported: the format version, or the validator's own limits |
| 3 | no verdict: a usage error, or the path cannot be examined |

With `--json` it prints the report as one JSON object:

```json
{
  "verdict": "invalid",
  "errors": [
    {
      "id": "ACT-5",
      "message": "must be the identifier of an option",
      "path": "content.json",
      "pointer": "/activities/0/answer"
    }
  ],
  "omitted": 0,
  "warnings": []
}
```

A `valid` report has `verdict` and `warnings`. An `unsupported` one also has `reason`, which is `"version"` or `"limits"`, and `message`. `pointer` is a [JSON Pointer](https://www.rfc-editor.org/rfc/rfc6901.html). At most 1,000 errors are listed; `omitted` counts the rest. Warnings, such as an asset that no record attaches, never change the verdict.

It writes nothing and runs nothing from the package. Its one [limit](./conformance.md#limits-and-resources) below the format's is on Markdown: it searches at most 2,000,000 characters of text for images, counting only text that contains `![`.

### Directory packages

Bun and Node.js open files and directories by path only, which bounds what the validator can guarantee.

For a directory that nothing changes during the check, it:

- takes names from directory listings, and never opens or lists a symbolic link or special file that is there;
- examines no more than 1,000 entries, and stops at the first listing that goes beyond;
- opens no file before every name and type has passed, and reads each file within its limit.

It does **not**:

- bound the memory of listing: Bun loads the whole listing of one directory before the validator sees its first name;
- prevent another process from redirecting it: a directory replaced by a link after it was examined is followed when its contents are listed, examined, or opened. The validator reports a change it detects, by comparing identities, sizes, and modification times, but one that is undone in time goes unnoticed, so names and file data from outside the package can influence the report;
- notice files added during the check.

Validate an untrusted package as an archive, or in a directory that nothing else can write to.

TypeScript code in the repository can call it directly:

```ts
import { validate } from "./validator/index";

const report = await validate("examples/programming");
if (report.verdict === "invalid") console.log(report.errors);
```

The validator is not published as a package.

## Conformance tests

The [conformance suite](../conformance/README.md) lists packages with the verdict a conforming validator reaches on each, and the requirement identifiers it may name. It is plain JSON and files, for implementations in any language, and lists the requirements that no package can test.

A passing suite does not prove conformance.
