# 0002: A package is one closed file tree, stored as a directory or a narrow ZIP

Status: accepted (2026-11-29)

## Context

Packages come from untrusted authors. ZIP tools disagree about colliding names, conflicting headers, hidden bytes, and false sizes, and file systems disagree about case, Unicode, and reserved names.

## Decision

- A package holds `manifest.json`, `content.json`, and the assets the manifest declares. Anything else, including empty directories, is invalid. Declared assets need not be used.
- An archive's directories derive from its paths, so both forms get the same tree checks.
- Paths are lowercase ASCII segments, compared byte for byte, at most 200 bytes and 8 segments, with no Windows device names.
- The ZIP profile is stricter than the APPNOTE: one volume, no ZIP64, no encryption, Store or Deflate, no archive comment, local records tiling the file up to the central directory, agreeing headers, and no symbolic links.
- Limits on entries and bytes apply to what is actually read, so traversal and decompression are bounded. Directory readers never follow a link in the package, and accept no more entries than the limit; bounding listing memory and resisting concurrent changes are only SHOULDs, because portable runtimes open files by path.

## Alternatives rejected

- Ignoring undeclared files: content could differ between readers without notice. The cost is that `.DS_Store` breaks a package, so producers archive from a clean staging directory.
- Rejecting unused declared assets: removing the last reference while editing would break the package.
- Snapshots or change detection for directories: costly machinery against a local writer who could change the files anyway.
- Requiring ZIP version 20 on directory entries, as the APPNOTE does: Info-ZIP and macOS write 10.
- Unicode or mixed-case paths: they need normalization and case-folding rules that implementations get wrong.
- Accepting any ZIP a library opens: libraries resolve ambiguities differently. Requiring contiguous records and a final 22-byte end record means no searching or guessing; archives with comments or prefixes must be rewritten.
- ZIP64: unnecessary below 256 MiB, and a second set of fields to reconcile.

## Consequences

An implementation must inspect raw ZIP records; many ZIP libraries do not expose enough to enforce the profile.
