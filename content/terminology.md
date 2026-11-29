---
title: Terminology
---

## Requirement keywords

The key words MUST, MUST NOT, REQUIRED, SHALL, SHALL NOT, SHOULD, SHOULD NOT, RECOMMENDED, NOT RECOMMENDED, MAY, and OPTIONAL are to be interpreted as described in BCP 14 ([RFC 2119](https://www.rfc-editor.org/rfc/rfc2119.html), [RFC 8174](https://www.rfc-editor.org/rfc/rfc8174.html)) when, and only when, they appear in all capitals.

Each requirement has an identifier, such as `PKG-1`, that diagnostics and conformance tests can cite. An identifier is never reused for a different rule once a version is published.

The specification pages are normative except for examples, notes introduced by "Note", and sections or pages marked non-normative. The introduction and resources pages are non-normative. Where the specification and a [schema](./schemas.md) or an example disagree, the text governs, and the disagreement is a bug.

## Terms

| Term | Meaning |
| --- | --- |
| **Package** | A set of files arranged as a [package structure](./package.md): a manifest, a content document, and assets. |
| **Directory package** | A package stored as a directory in a file system. |
| **Archive** | A package stored as a single ZIP file that follows the [ZIP profile](./archive.md). |
| **Entry** | A file or directory in a package. |
| **Path** | The location of a file or directory relative to the package root. |
| **Manifest** | The file `manifest.json`: metadata about the package. |
| **Content document** | The file `content.json`: the package's records. |
| **Asset** | A media file under `assets/`, declared in the manifest. |
| **Record** | A material or an activity. |
| **Material** | Content meant to be read on its own. |
| **Activity** | A prompt with an answer key. |
| **Answer key** | The part of an activity that states which responses are correct. |
| **Response** | A value offered as an answer to an activity. |
| **Attachment** | A record's reference to an asset, with a text alternative. |
| **Reader** | Software that imports packages in order to use their content. |
| **Validator** | Software that reports whether a package conforms. |
| **Producer** | Software or a person that writes packages. |
| **Implementation** | A reader or a validator. |

## Sizes

KiB and MiB are 1,024 and 1,048,576 bytes. A *character* is a Unicode code point: string length limits count code points, not bytes or UTF-16 code units.
