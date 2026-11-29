---
title: Braivo Learning Format
description: An open, extensible format for portable learning content.
---

A Braivo package holds learning content: text to learn from, questions with their correct answers, and the images and audio they use. It is a directory of two JSON files, with an `assets/` folder if it has media, or a ZIP archive of that directory, whose name should end in `.braivo`.

Any application can implement the format. Nothing in it depends on the Braivo platform.

## Status

This is **draft 0.1**. It is unpublished and may change in incompatible ways without a new version number. Do not rely on it for content you cannot regenerate.

## Start here

- [Motivation](./motivation.md): why another format, and how it relates to existing ones.
- [Design principles and scope](./design.md): what the format covers, and what it leaves out.
- [Quick start](./quick-start.md): write a package by hand.
- [Examples](./examples.md): four complete packages.
- [Validator and conformance tests](./validator.md): check a package, or an implementation.

## Specification

| Page | Defines | Requirement IDs |
| --- | --- | --- |
| [Terminology](./terminology.md) | Terms and requirement keywords | |
| [Package structure](./package.md) | Files, paths, limits, JSON | `PKG`, `LIM`, `JSON` |
| [ZIP profile](./archive.md) | The `.braivo` archive | `ZIP` |
| [Manifest](./manifest.md) | `manifest.json` | `MAN` |
| [Content model](./content-model.md) | Materials, activities, identifiers | `CNT` |
| [Activities](./activities.md) | Activity types and answer keys | `ACT` |
| [Media](./media.md) | Assets and attachments | `MED` |
| [Text and language](./text.md) | Strings, Markdown, math, language tags | `TXT`, `LANG` |
| [Extensions](./extensions.md) | Additional metadata | `EXT` |
| [Versioning](./versioning.md) | Format versions | `VER` |
| [Conformance](./conformance.md) | Readers, validators, and their verdicts | `CNF` |
| [Security](./security.md) | Handling untrusted packages | `SEC` |

## Contributing

The specification is developed at [github.com/braivo/spec](https://github.com/braivo/spec). See the [contribution guidelines](../CONTRIBUTING.md) and [project license terms](../LICENSE.md). Implementing the format requires no license from the Braivo platform.
