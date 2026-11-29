---
title: JSON Schemas
---

This page is non-normative. Where a schema and the specification disagree, the specification governs.

| Document | Schema | Identifier |
| --- | --- | --- |
| `manifest.json` | [manifest.json](../schemas/0.1/manifest.json) | `https://braivo.org/schema/0.1/manifest.json` |
| `content.json` | [content.json](../schemas/0.1/content.json) | `https://braivo.org/schema/0.1/content.json` |

They use [JSON Schema 2020-12](https://json-schema.org/draft/2020-12/json-schema-core). The files of a package do not name a schema: a `$schema` member is [not allowed](./package.md#json-documents). To use a schema in an editor, associate it with the file name in the editor's settings.

While 0.1 is a draft, the schemas may change without a new identifier.

## What the schemas do not check

A document that passes its schema can still make a package invalid. Implementations check these separately:

| Subject | Requirements |
| --- | --- |
| File tree, paths, entry types, reading | PKG-1 to PKG-13 |
| ZIP archives | ZIP-1 to ZIP-16 |
| Byte limits and entry count | LIM-1 to LIM-6 |
| JSON text, before parsing into values | JSON-1, JSON-3 to JSON-6 |
| License list membership | MAN-6 |
| Asset paths: device names and total length | PKG-6, PKG-7 as applied by MAN-7 |
| Record count across both arrays | CNT-3 |
| Identifier uniqueness | CNT-7, ACT-4 |
| References to materials, assets, and options | CNT-9 (existence), MED-7, ACT-5 |
| Asset content and image dimensions | MED-2 to MED-5 |
| One attachment per asset in a record | MED-8 |
| Images in Markdown | TXT-7 |
| Full language tag syntax | LANG-1 (a schema checks only the overall shape) |
| NFC distinctness of text answers | ACT-8 |
| Order of interval bounds | ACT-12 |

The [validator](./validator.md) checks every requirement on packages. Requirements on the behavior of implementations are outside what any schema can express. A schema validator also does not reproduce the [check order](./conformance.md#check-order) or the recovery from unknown activity types.
