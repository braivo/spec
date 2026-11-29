# 0006: Declared, self-contained media; optional license and attribution

Status: accepted (2026-11-29)

## Decision

- The manifest maps each asset path to PNG, JPEG, or MP3; the path's suffix must agree.
- Validation is structural: enough to reject a wrong type or a bare header, plus image dimensions. Animated PNG is rejected. Readers bound decoding and fall back to the text alternative.
- Records use media through attachments. Images need `alt` (empty if decorative), audio needs `transcript`.
- Nothing remote: links are opened only by the user.
- `license` is optional: one non-deprecated identifier from a pinned SPDX License List, covering the whole package. Absence grants nothing.
- `attribution` is optional plain text. Derived packages keep it, and keep the license or its absence.

## Alternatives rejected

- Media inside Markdown: a second reference syntax with its own path resolution.
- Remote URLs: content changes or disappears, and loading it tracks learners.
- SVG, HTML, video: active content or unneeded.
- Animation budgets: frame limits to agree on, with no use case.
- Requiring full decoding: verdicts would depend on each decoder.
- A required license: blocks private exchange and pushes authors to grant rights they do not mean to.
- A list of author names: loses source, license, and change notices that licenses require.
- License expressions, `LicenseRef-`, per-asset licenses: need rules for combining and for carrying license text.
