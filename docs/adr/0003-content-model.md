# 0003: One content document with materials and activities

Status: accepted (2026-11-29)

## Context

Learning content has things to read and things to answer. The four example subjects need both, not always linked.

## Decision

- `content.json` holds `materials` and `activities`; either may be empty, not both. Activities may cite materials.
- A material is rich text with attachments and tags. There are no subject-specific record types.
- The package ID is a UUIDv4. Record and option IDs are short ASCII tokens, record IDs unique across both arrays. References use IDs, never positions or labels.
- Tags are a flat list.
- Records are capped at 10,000; per-record counts (tags, citations, attachments, options, answers) are bounded only by document size.

## Alternatives rejected

- Optional `materials` or `activities`: an empty array costs little and gives every reader one shape.
- Small per-field count caps: arbitrary, and redundant with the byte limit. Readers may set local limits.
- Activities only, with context inside each: duplicates text and loses standalone reading.
- Requiring a material per activity: a true/false question would have to invent one.
- Lexical or grammatical entities: freezes a domain model before a second implementation needs it.
- Several content files: adds ordering and lookup rules no example needs.
- Slugs as package IDs: collide between publishers.
