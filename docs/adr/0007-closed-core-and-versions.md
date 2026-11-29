# 0007: A closed core, inert extensions, exact versions

Status: accepted (2026-11-29)

## Context

A reader cannot tell whether a member it does not know is safe to ignore, and authors need one target that all validators agree on.

## Decision

- Unknown core members and malformed records make a package invalid.
- An unknown activity type is invalid. A reader may waive that one rule, skip the activity, and declare the import partial.
- `extensions` exists only in the manifest, keyed by `https` URIs that end in a version number and are compared as strings. Extensions cannot change core meaning, and unknown ones are ignored.
- `formatVersion` is matched exactly; unsupported is a verdict distinct from invalid. Published versions and schema identifiers never change.

## Alternatives rejected

- Ignoring unknown members: a typo or a newer feature silently loses content.
- `requiredExtensions`, extension activity types, a registry: negotiation and trust rules with no use case yet.
- Compatibility by major version: 0.x versions promise none.
- Extension data on records: opens every object; manifest annotations by record ID suffice.
