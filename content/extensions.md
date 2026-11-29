---
title: Extensions
---

Extensions carry information the core does not define, in the manifest's `extensions` object. They are the only place for it: the rest of the core is [closed](./package.md#json-documents).

```json
{
  "extensions": {
    "https://example.com/braivo/levels/1": {
      "records": { "apple-in-italian": "A1" }
    }
  }
}
```

An extension that annotates records refers to them by identifier, as above.

**EXT-1** Each member name of `extensions` MUST be at most 200 characters and match this pattern: an `https` URI whose last path segment is a version number.

```text
^https://[a-z0-9]([a-z0-9.-]*[a-z0-9])?(/[A-Za-z0-9._~-]+)*/[1-9][0-9]*$
```

The pattern alone decides whether a name is allowed.

**EXT-2** Each member value MUST be an object. Its content is limited only by the [JSON rules](./package.md#json-documents) and limits.

The URI names the extension and is compared as an exact string. It need not resolve.

**EXT-3** An extension MUST NOT change the meaning or validity of anything in the core.

**EXT-4** A reader MUST ignore an extension it does not support, and MUST import the package as if the extension were absent. If it supports an extension but finds its data invalid, it MUST ignore that data and MUST NOT reject the package. A reader that rewrites a package MAY preserve extensions.

**EXT-5** A validator MUST NOT report a package as invalid because of the content of an extension, beyond EXT-1, EXT-2, and the JSON rules.

**EXT-6** Whoever defines an extension SHOULD use a domain they control, never change the meaning of a published URI, and give a changed definition a new version number.

This version has no way to require an extension, to define activity types or core members, or to attach extension data anywhere but the manifest. There is no extension registry.
