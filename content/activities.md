---
title: Activities
---

An activity states a prompt and an answer key. The key defines which responses **match**. How a reader asks for a response, turns input into a response, scores it, gives feedback, or schedules the activity is up to the reader. A reader may also just show the key for self-checking.

**ACT-1** An activity's `type` string MUST be `"choice"`, `"text"`, or `"number"`.

Any other string names an *unknown type*. The members of such an activity have no defined meaning beyond those [common to all activities](./content-model.md#activities), so JSON-7 does not apply to the rest. See [conformance](./conformance.md#unknown-activity-types) for how a reader may skip it. An activity without a string `type` violates [CNT-5](./content-model.md#activities), and only the common members are defined for it.

**ACT-2** An implementation that reports whether a response matches an answer key MUST decide it as defined for the activity's type below.

## Choice

One option out of several is correct. True/false is a choice with two options.

```json
{
  "id": "sky",
  "type": "choice",
  "prompt": { "text": "The sky on a clear day is blue." },
  "options": [
    { "id": "true", "label": { "text": "True" } },
    { "id": "false", "label": { "text": "False" } }
  ],
  "answer": "true"
}
```

**ACT-3** `options` MUST be an array of at least 2 objects, each with exactly the REQUIRED members `id`, an [identifier](./content-model.md#identifiers), and `label`, a [text object](./text.md#text-objects).

**ACT-4** No two options of an activity may have the same `id`. Different activities may reuse option identifiers.

**ACT-5** `answer` is REQUIRED and MUST equal the `id` of one of the activity's options.

A response is an option identifier. It matches if it equals `answer`.

**ACT-6** A producer SHOULD NOT write prompts or labels that depend on the order of options, such as "all of the above": a reader may display them in any order.

## Text

The response is a string equal to one of the accepted answers.

```json
{
  "id": "why",
  "type": "text",
  "prompt": { "text": "How do you say \"why\" in Italian?" },
  "answerLanguage": "it",
  "answers": ["perché"]
}
```

**ACT-7** `answers` is REQUIRED and MUST be a non-empty array of [lines](./text.md#strings), each of 1 to 500 characters. They are plain strings, not Markdown.

**ACT-8** No two entries of `answers` may be equal after both are converted to Unicode Normalization Form C ([NFC](https://www.unicode.org/reports/tr15/)).

**ACT-9** `answerLanguage` is OPTIONAL: the [language tag](./text.md#language) of the answers, if it differs from the package's default.

A response matches if, after both are converted to NFC, the whole response equals the whole of an accepted answer, code point for code point. Nothing else is changed: case, accents, punctuation, and white space count. `answerLanguage` does not affect matching.

Note: with the key above, `perché` matches whether `é` is typed as one code point or as `e` followed by a combining accent. `perche`, `Perché`, and `perché` followed by a space do not match. A producer lists each accepted variant.

## Number

The response is a decimal number within a closed interval.

```json
{
  "id": "pi",
  "type": "number",
  "prompt": { "text": "Approximate π: give a number within 0.001 of 3.1416." },
  "answer": { "min": "3.1406", "max": "3.1426" }
}
```

**ACT-10** `answer` is REQUIRED and MUST be an object with exactly the REQUIRED members `min` and `max`, each a decimal string.

**ACT-11** A decimal string MUST be at most 40 characters: an optional `-`, an integer part without redundant leading zeros, and optionally `.` followed by digits:

```text
^-?(0|[1-9][0-9]*)(\.[0-9]+)?$
```

There is no exponent, plus sign, space, or digit grouping.

**ACT-12** `min` MUST NOT be greater than `max`.

A response is an exact decimal number. It matches if `min` ≤ response ≤ `max`. Comparison is exact in base 10, without rounding to binary floating point; `-0` equals `0`, and trailing fractional zeros do not change a value. An exact answer has equal `min` and `max`.

**ACT-13** A producer SHOULD state any unit in the prompt.
