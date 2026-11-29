/** Checks of the kinds of values that both documents are made of. */
import { Parser } from "commonmark";

import { isLanguageTag } from "./language";
import { MARKDOWN_BUDGET } from "./limits";
import { quote, type Findings } from "./report";

export type JsonObject = Record<string, unknown>;

export function isObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** A member of a parsed object, never one its prototype supplies. */
export function member(object: JsonObject, name: string): unknown {
  return Object.hasOwn(object, name) ? object[name] : undefined;
}

/** A segment of a JSON Pointer. */
export function pointerSegment(name: string): string {
  return name.replaceAll("~", "~0").replaceAll("/", "~1");
}

/** Whether a string has `min` to `max` code points. */
export function hasLength(value: string, min: number, max: number): boolean {
  // A code point is 1 or 2 UTF-16 code units.
  if (value.length > max * 2) return false;
  let length = value.length;
  if (length > max || length < min * 2) length = [...value].length;
  return length >= min && length <= max;
}

/** The control characters are U+0000 to U+001F and U+007F to U+009F. */
const NOT_IN_LINE = /\p{Cc}/u;
const NOT_IN_TEXT = /[^\P{Cc}\t\n\r]/u;

const MAX_MARKDOWN = 20_000;

/**
 * One document and where to report on it. `id` names the requirement that a
 * value of the wrong type or length violates.
 */
export class Document {
  private markdown = 0;

  constructor(
    readonly path: string,
    private readonly findings: Findings,
  ) {}

  fail(id: string, pointer: string, message: string): void {
    this.findings.fail(id, message, this.path, pointer);
  }

  /** JSON-7: no members but those listed. */
  closed(object: JsonObject, pointer: string, members: readonly string[]): void {
    for (const name of Object.keys(object)) {
      if (!members.includes(name)) {
        this.fail("JSON-7", `${pointer}/${pointerSegment(name)}`, `unknown member ${quote(name)}`);
      }
    }
  }

  /** A line: a string without control characters (TXT-2). */
  line(value: unknown, id: string, pointer: string, min: number, max: number): boolean {
    return this.string(value, id, pointer, min, max, NOT_IN_LINE, "TXT-2");
  }

  /** Plain text: tab, line feed, and carriage return are allowed besides (TXT-3). */
  plain(value: unknown, id: string, pointer: string, min: number, max: number): boolean {
    return this.string(value, id, pointer, min, max, NOT_IN_TEXT, "TXT-3");
  }

  private string(
    value: unknown,
    id: string,
    pointer: string,
    min: number,
    max: number,
    forbidden: RegExp,
    characters: string,
  ): boolean {
    if (typeof value !== "string") {
      this.fail(id, pointer, "must be a string");
      return false;
    }
    let valid = true;
    if (!hasLength(value, min, max)) {
      this.fail(id, pointer, `must have ${min} to ${max} characters`);
      valid = false;
    }
    if (forbidden.test(value)) {
      this.fail(characters, pointer, "has a control character that is not allowed");
      valid = false;
    }
    return valid;
  }

  /** A language tag member (LANG-1), whose type is a matter for `id`. */
  language(value: unknown, id: string, pointer: string): void {
    if (typeof value !== "string") this.fail(id, pointer, "must be a language tag");
    else if (!isLanguageTag(value)) {
      this.fail("LANG-1", pointer, `${quote(value)} is not a well-formed language tag`);
    }
  }

  /** A text object (TXT-4); `id` is violated if there is no object at all. */
  text(value: unknown, id: string, pointer: string): void {
    if (!isObject(value)) return this.fail(id, pointer, "must be a text object");
    this.closed(value, pointer, ["text", "language"]);
    const language = member(value, "language");
    if (language !== undefined) this.language(language, "TXT-4", `${pointer}/language`);

    const text = member(value, "text");
    this.plain(text, "TXT-4", `${pointer}/text`, 1, MAX_MARKDOWN);
    // Every image starts with `![`, written literally. Over-long text is invalid
    // already, and skipping it bounds the work of one parse.
    if (typeof text !== "string" || !hasLength(text, 1, MAX_MARKDOWN) || !text.includes("![")) {
      return;
    }
    this.markdown += text.length;
    if (this.markdown > MARKDOWN_BUDGET) {
      this.findings.unchecked = `more than ${MARKDOWN_BUDGET} characters of Markdown would have to be searched for images`;
    } else if (hasImage(text)) {
      this.fail("TXT-7", `${pointer}/text`, "has a Markdown image; media is attached instead");
    }
  }
}

/** Whether CommonMark finds an image in the text. */
function hasImage(markdown: string): boolean {
  const walker = new Parser().parse(markdown).walker();
  for (let event = walker.next(); event; event = walker.next()) {
    if (event.node.type === "image") return true;
  }
  return false;
}
