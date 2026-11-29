---
title: Package structure
---

A package has one logical structure, whether it is stored as a directory or as an [archive](./archive.md). The requirements on this page apply to both forms unless they name one.

```text
manifest.json
content.json
assets/
  apple.png
  audio/
    mela.mp3
```

## Files

**PKG-1** The root of a package MUST contain the files `manifest.json` and `content.json`.

**PKG-2** Every asset [declared in the manifest](./manifest.md#members) MUST exist as a file.

**PKG-3** A package MUST NOT contain any file other than `manifest.json`, `content.json`, and the declared assets.

**PKG-4** Every directory below the package root MUST contain at least one file, directly or in a subdirectory.

Directories mean something only as the places of files. A producer creates each one when it has a file to put there.

Note: files that tools add silently, such as `.DS_Store`, `Thumbs.db`, or `__MACOSX/`, make a package invalid.

## Paths

A path is one or more segments separated by `/`.

**PKG-5** Each segment MUST be 1 to 64 characters from `a`–`z`, `0`–`9`, `.`, `_`, and `-`, MUST start with a letter or digit, and MUST NOT end with `.`:

```text
^[a-z0-9]([a-z0-9._-]{0,62}[a-z0-9_-])?$
```

**PKG-6** The part of a segment before its first `.`, or the whole segment if it has none, MUST NOT be a Windows device name: `con`, `prn`, `aux`, `nul`, `com0`–`com9`, or `lpt0`–`lpt9`.

**PKG-7** A path MUST NOT exceed 200 bytes or 8 segments.

**PKG-8** A path MUST NOT be both a file and a directory, and an archive MUST NOT have two records with the same name. The directories of an archive are every proper prefix of an entry's path (`assets` and `assets/audio` for `assets/audio/mela.mp3`) and the path of every [directory entry](./archive.md#entries).

**PKG-9** An implementation MUST compare paths byte for byte. It MUST NOT decode, normalize, or change the case of a path to make a reference match.

## Entry types

**PKG-10** A directory package MUST consist only of regular files and directories: no symbolic links, devices, sockets, named pipes, or other special entries. [ZIP-14](./archive.md#entries) is the corresponding rule for archives.

**PKG-11** An implementation reading a directory package MUST NOT follow a symbolic link or similar redirection that is present in the package, either while listing it or when opening a file, and MUST confirm that what it opened is a regular file. It MUST take names from directory listings, so that a file system that ignores case cannot make a differently named file match. It MUST check the names and types of all entries before it reads the content of any file, and MUST NOT accept or open more entries than LIM-1 allows.

The package root itself may be reached through a link.

**PKG-12** An implementation reading a directory package SHOULD bound the memory that listing it takes, and SHOULD protect itself against changes made to the directory while it reads it. It SHOULD report a package that it notices changing, and in which it has found no violation, as [unsupported](./conformance.md#limits-and-resources).

Note: PKG-12 asks for what not every runtime can provide. One that opens files by path cannot stop another process from putting a link in a directory's place between a check and an open. See [security](./security.md#guidance).

## Limits

| ID | A package MUST NOT exceed |
| --- | --- |
| **LIM-1** | 1,000 entries: files and directories, not counting the root |
| **LIM-2** | 1 MiB for `manifest.json` |
| **LIM-3** | 16 MiB for `content.json` |
| **LIM-4** | 32 MiB for each asset |
| **LIM-5** | 512 MiB for all files together |
| **LIM-6** | 256 MiB for an archive file |

LIM-2 to LIM-5 apply to uncompressed bytes. Other limits are stated with the values they bound. An implementation may support [less than these limits](./conformance.md#limits-and-resources).

**PKG-13** An implementation MUST apply the byte limits to the bytes it actually reads or decompresses, whatever sizes were declared, and MUST stop reading a file as soon as it exceeds one.

Note: LIM-6 bounds the archive file and LIM-5 its contents, so a directory package near LIM-5 whose media compresses poorly cannot be archived within LIM-6.

## JSON documents

These rules apply to `manifest.json` and `content.json`.

**JSON-1** The file MUST be a JSON text as defined by [RFC 8259](https://www.rfc-editor.org/rfc/rfc8259.html), encoded in UTF-8 without a byte order mark.

**JSON-2** The top-level value MUST be an object.

**JSON-3** An object MUST NOT have two members whose names are equal after escape sequences are decoded.

**JSON-4** Member names and strings MUST NOT contain unpaired surrogate code points.

**JSON-5** Objects and arrays MUST NOT be nested more than 32 deep; the top-level object is at depth 1.

**JSON-6** Every number MUST convert to a finite IEEE 754 binary64 value.

**JSON-7** An object defined by this specification MUST NOT have members other than those the specification defines for it.

JSON-7 does not restrict the member names of the [`assets` map](./manifest.md#members), of [extensions](./extensions.md), or of an activity of an [unknown type](./activities.md).

Note: `null` is not a substitute for an absent member. A member set to `null` has the wrong type.
