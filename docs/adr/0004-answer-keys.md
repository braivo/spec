# 0004: Answer keys define matching, not scoring

Status: accepted (2026-11-29)

## Context

"Accepted answers" and "tolerance" mean different things to different readers unless the comparison is specified. Scoring and input handling legitimately differ between applications.

## Decision

- The format defines which response values match; input widgets, input conversion, scoring, feedback, and scheduling are the application's.
- `choice`: one correct option ID. True/false is a choice.
- `text`: whole-string equality after NFC with any of the listed answers.
- `number`: a closed interval of decimal strings, compared exactly; equal bounds mean an exact value.

## Alternatives rejected

- A true/false type: a second way to say the same thing.
- Multiple correct options: no example needs them yet.
- Case folding, trimming, accent removal, regular expressions: locale-dependent, and wrong for languages and code. Authors list variants.
- JSON numbers and value-plus-tolerance: binary floating point makes interval endpoints differ between runtimes.
