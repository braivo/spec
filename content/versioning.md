---
title: Versioning
---

A package states its format version in the manifest's [`formatVersion`](./manifest.md#members). This specification defines version `"0.1"`.

**VER-1** An implementation MUST decide whether it supports a package by comparing `formatVersion` exactly with the versions it implements. It MUST NOT assume that `"0.2"`, `"0.1.1"`, or any other string is compatible.

**VER-2** An implementation MUST report a version it does not support as [unsupported](./conformance.md#check-order), not invalid, and MUST NOT apply this version's other requirements to such a package beyond those checked before the version.

**VER-3** An implementation MUST use its own copies of the rules and schemas for the versions it supports. It MUST NOT obtain them from a location a package supplies.

## Publication

Draft 0.1 is unpublished: its text, schemas, and examples may still change.

Once a version is published, its specification, schemas, and schema identifiers never change. Corrections ship as a new version. Before 1.0, any version may break compatibility with an earlier one. From 1.0, a breaking change requires a new major version; what a later minor version may add will be defined before the first one.

The format version is unrelated to a package's own revisions, which this version does not number.
