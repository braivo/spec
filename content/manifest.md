---
title: Manifest
---

`manifest.json` is a [JSON document](./package.md#json-documents) that describes the package.

```json
{
  "formatVersion": "0.1",
  "id": "0d6f8c52-3b1a-4e97-8a40-6c2d9f1b7e35",
  "title": "Italian: first words",
  "description": "Everyday words for English speakers.",
  "language": "en",
  "license": "CC0-1.0",
  "assets": {
    "assets/apple.png": "image/png"
  }
}
```

## Members

| ID | Member | Presence | Requirement |
| --- | --- | --- | --- |
| **MAN-1** | `formatVersion` | REQUIRED | A string naming the [format version](./versioning.md). This specification defines `"0.1"`. |
| **MAN-2** | `id` | REQUIRED | A version 4 UUID ([RFC 9562](https://www.rfc-editor.org/rfc/rfc9562.html#section-5.4)) in lowercase, hyphenated form. |
| **MAN-3** | `title` | REQUIRED | A [line](./text.md#strings) of 1 to 200 characters. |
| **MAN-4** | `description` | OPTIONAL | [Plain text](./text.md#strings) of 1 to 2,000 characters. |
| **MAN-5** | `language` | REQUIRED | The package's default [language tag](./text.md#language). |
| **MAN-6** | `license` | OPTIONAL | One license identifier from the [SPDX License List 3.29.0](https://github.com/spdx/license-list-data/blob/v3.29.0/json/licenses.json) that is not marked deprecated, spelled exactly as listed. License expressions and `LicenseRef-` identifiers are not allowed. |
| **MAN-11** | `attribution` | OPTIONAL | [Plain text](./text.md#strings) of 1 to 20,000 characters: [credits and notices](#license-and-attribution). |
| **MAN-7** | `assets` | OPTIONAL | An object that maps each asset's [path](./package.md#paths), starting with `assets/`, to its [media type](./media.md#media-types). Absent means no assets. |
| **MAN-8** | `extensions` | OPTIONAL | An object of [extensions](./extensions.md). |

The form of a version 4 UUID is:

```text
^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$
```

`title`, `description`, and `attribution` are in the default language.

## Identity

The `id` identifies a package independently of its file name, location, and title.

**MAN-9** A producer SHOULD keep the `id` across revisions of the same package, and SHOULD assign a new one to an independent fork or a separately published translation.

This version defines no way to order revisions, merge them, or refer from one package to another.

## License and attribution

A `license` covers the whole package: both documents and every asset. Content under different licenses goes in separate packages. A package without a `license` grants no permission: its absence does not mean the content is free to use. This version cannot express custom licenses or license expressions.

**MAN-10** A producer that states a `license` MUST have the right to distribute the whole package under it.

`attribution` holds what a recipient should keep with the content, such as authors, sources, copyright and license notices, and a record of changes.

**MAN-12** A producer that writes a package derived from another MUST carry over its `attribution`, to which it may add, and MUST carry over its `license` or the absence of one. It changes or removes either only on a deliberate decision of the person responsible for the new package, never on its own.

Non-normative example for content shared under CC BY 4.0:

```json
{
  "license": "CC-BY-4.0",
  "attribution": "Italian: first words, by Example Author: https://example.com/italian\nLicense: https://creativecommons.org/licenses/by/4.0/\nChanges: example sentences added by Example Editor."
}
```
