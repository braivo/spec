---
title: Content model
---

`content.json` is a [JSON document](./package.md#json-documents) holding two arrays of records:

- **materials**: content meant to be read on its own;
- **activities**: prompts with answer keys.

An activity may cite materials as context. Neither kind requires the other.

```json
{
  "materials": [
    {
      "id": "mela",
      "body": { "text": "*La mela* means *the apple*. It is feminine." },
      "tags": ["food"]
    }
  ],
  "activities": [
    {
      "id": "apple-in-italian",
      "type": "text",
      "prompt": { "text": "How do you say \"the apple\" in Italian?" },
      "answerLanguage": "it",
      "answers": ["la mela"],
      "materials": ["mela"]
    }
  ]
}
```

## Content document

**CNT-1** The content document MUST have the members `materials` and `activities`, both arrays of objects. Either may be empty.

**CNT-2** The two arrays MUST together contain at least one record.

**CNT-3** The two arrays MUST NOT together contain more than 10,000 records.

A package of questions only has `"materials": []`, and one of reading material only has `"activities": []`.

The order of records is the producer's suggested reading order. A reader may present them in any order.

## Materials

**CNT-4** A material has the following members.

| Member | Presence | Value |
| --- | --- | --- |
| `id` | REQUIRED | An [identifier](#identifiers) |
| `body` | REQUIRED | A [text object](./text.md#text-objects) |
| `attachments` | OPTIONAL | [Attachments](./media.md#attachments) |
| `tags` | OPTIONAL | [Tags](#tags) |

## Activities

**CNT-5** An activity has the following members, plus those of its [type](./activities.md).

| Member | Presence | Value |
| --- | --- | --- |
| `id` | REQUIRED | An [identifier](#identifiers) |
| `type` | REQUIRED | A string naming the [activity type](./activities.md) |
| `prompt` | REQUIRED | A [text object](./text.md#text-objects) |
| `explanation` | OPTIONAL | A text object explaining the answer |
| `materials` | OPTIONAL | [Citations](#citations) |
| `attachments` | OPTIONAL | [Attachments](./media.md#attachments) |
| `tags` | OPTIONAL | [Tags](#tags) |

## Identifiers

**CNT-6** The identifier of a record or of a [choice option](./activities.md#choice) MUST be 1 to 64 ASCII letters, digits, `_`, or `-`, starting with a letter or digit:

```text
^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$
```

Identifiers are case-sensitive.

**CNT-7** No two records in a package, whether materials or activities, may have the same identifier.

**CNT-8** A producer SHOULD keep an identifier when it edits, moves, or reorders a record or option, and SHOULD assign a new one to a replacement with a different meaning.

## Citations

**CNT-9** An activity's `materials` MUST be an array of distinct identifiers, each of a material in the same package.

## Tags

**CNT-10** `tags` MUST be an array of distinct [lines](./text.md#strings) of 1 to 64 characters.

Tags are free-form labels for classification, compared exactly. They have no hierarchy and no defined vocabulary.
