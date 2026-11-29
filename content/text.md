---
title: Text and language
---

## Strings

**TXT-1** A reader MUST display plain strings, meaning all strings other than the `text` of a [text object](#text-objects), literally: never as Markdown or HTML.

**TXT-2** A *line* MUST NOT contain a control character (U+0000–U+001F or U+007F–U+009F).

**TXT-3** *Plain text* and the `text` of a text object MUST NOT contain a control character other than tab (U+0009), line feed (U+000A), and carriage return (U+000D).

## Text objects

Prose that a learner reads is a text object:

```json
{ "text": "Come si dice *apple*?", "language": "it" }
```

**TXT-4** A text object has the REQUIRED member `text`, a string of 1 to 20,000 characters of Markdown, and the OPTIONAL member `language`, a [language tag](#language).

## Markdown

The `text` of a text object is [CommonMark 0.31.2](https://spec.commonmark.org/0.31.2/), without extensions.

**TXT-5** A reader that renders Markdown MUST interpret it as CommonMark 0.31.2 does, except as TXT-6 and TXT-8 restrict it. A reader MAY instead show the source.

**TXT-6** A reader MUST NOT interpret raw HTML. It shows what CommonMark parses as an HTML block or raw HTML as literal text.

**TXT-7** A text object MUST NOT contain anything that CommonMark parses as an image. Media is added with [attachments](./media.md#attachments).

**TXT-8** A reader MUST NOT open a link except on an explicit action by the user, and MUST NOT make a link openable unless its destination passes these steps in order:

1. Take the destination that CommonMark yields, with escapes and character references resolved. Do not resolve it against any base.
2. It begins with the following, so that it names a scheme and a host, with no user information:

   ```text
   ^https://[A-Za-z0-9][A-Za-z0-9.-]*(:[0-9]+)?([/?#]|$)
   ```

3. A URL parser, such as that of the [URL Standard](https://url.spec.whatwg.org/), accepts it without a base.

The reader opens the parser's serialization of the URL, not the original string. Every other destination is inert.

Non-normative: `https://example.org/a` can be opened. `<https:example.org>`, `https:///a`, `//example.org`, `/a`, `a.md`, `http://example.org`, and `https://user@example.org` are inert.

## Code

A fenced code block may name a language in its info string, for example `python`, as a hint for highlighting. Code is displayed, [never executed](./security.md).

## Math

Write simple mathematics in prose with Unicode characters: `x² + 1`, `π ≈ 3.14`.

A fenced code block whose info string's first word is `math` is a hint that it holds TeX source:

````markdown
The area of a circle with radius r is π times r squared:

```math
A = \pi r^2
```
````

It is a code block like any other. This version defines no typesetting, TeX subset, or macros.

**TXT-9** A producer SHOULD give a readable equivalent in the surrounding prose whenever understanding depends on a formula in a `math` block.

**TXT-10** A reader MUST NOT treat dollar signs as math delimiters: `$` has no special meaning.

## Language

**LANG-1** A language tag MUST be at most 100 characters and match the `Language-Tag` syntax of [RFC 5646 section 2.1](https://www.rfc-editor.org/rfc/rfc5646.html#section-2.1) ([BCP 47](https://www.rfc-editor.org/info/bcp47)), which includes grandfathered tags such as `i-klingon` and private-use tags such as `x-test`. It MUST NOT repeat a variant subtag or an extension singleton, ignoring case. Subtags are not checked against the language subtag registry.

**LANG-2** An implementation that compares language tags MUST ignore case.

**LANG-3** The language of a value MUST be taken from its own `language` member (or, for accepted answers, the activity's `answerLanguage`) and otherwise from the manifest's `language`.

Nothing else is inherited: for example, an activity's prompt does not take the language of its answers.

Language tags describe content, for instance for fonts, speech, or keyboards. A reader's or learner's locale does not change what a package means.

This version has no markup for a span of another language within a text, and no alternative translations of a value.
