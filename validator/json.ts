/**
 * JSON-1 to JSON-6. `JSON.parse` silently drops duplicate names and cannot see
 * a byte order mark, lone surrogates, or depth, so the text is scanned first.
 */
import { quote, type Findings } from "./report";

const MAX_DEPTH = 32;

const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

/** The top-level object of a document, or nothing after reporting why not. */
export function parseDocument(
  bytes: Uint8Array,
  path: string,
  findings: Findings,
): Record<string, unknown> | undefined {
  const fail = (id: string, message: string) => findings.fail(id, message, path);
  let text: string;
  try {
    text = decoder.decode(bytes);
  } catch (error) {
    if (!(error instanceof TypeError)) throw error;
    return void fail("JSON-1", "the file is not UTF-8");
  }
  const marked = text.startsWith("﻿");
  if (marked) {
    fail("JSON-1", "the file begins with a byte order mark");
    text = text.slice(1);
  }

  const faults = scan(text);
  for (const { id, message } of faults) fail(id, message);
  // A text that is not JSON, or too deep, was not read to its end.
  if (marked || faults.length > 0) return;

  const value: unknown = JSON.parse(text);
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return void fail("JSON-2", "the top-level value is not an object");
  }
  return value as Record<string, unknown>;
}

export interface ScanFault {
  id: "JSON-1" | "JSON-3" | "JSON-4" | "JSON-5" | "JSON-6";
  message: string;
}

const SPACE = /[\t\n\r ]*/y;
// RFC 8259 names the control characters a string must escape.
// oxlint-disable-next-line no-control-regex
const PLAIN = /[^"\\\u0000-\u001F]*/y;
const ESCAPE = /\\(?:["\\/bfnrt]|u[0-9A-Fa-f]{4})/y;
const NUMBER = /-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?/y;
const LITERAL = /true|false|null/y;

/**
 * Reads an RFC 8259 text and reports the first violation of each rule. It stops
 * at a syntax error and at excessive depth. It keeps its own stack, so that
 * nesting cannot exhaust the call stack.
 */
export function scan(text: string): ScanFault[] {
  const faults = new Map<ScanFault["id"], string>();
  const add = (id: ScanFault["id"], message: string) => {
    if (!faults.has(id)) faults.set(id, message);
  };
  const result = () => [...faults].map(([id, message]) => ({ id, message }));

  let at = 0;
  /** The open containers: the member names of an object, or null for an array. */
  const open: (Set<string> | null)[] = [];

  const match = (pattern: RegExp): string | undefined => {
    pattern.lastIndex = at;
    const found = pattern.exec(text)?.[0];
    if (found !== undefined) at = pattern.lastIndex;
    return found;
  };
  const skip = () => void match(SPACE);
  const take = (character: string): boolean => {
    if (text[at] !== character) return false;
    at++;
    return true;
  };
  const syntax = () => {
    const line = text.slice(0, at).split("\n").length;
    add("JSON-1", `the file is not a JSON text: unexpected input on line ${line}`);
    return result();
  };

  /** The string that starts here, decoded. */
  const string = (): string | undefined => {
    const start = at;
    if (!take('"')) return;
    let escaped = false;
    for (;;) {
      match(PLAIN);
      if (take('"')) break;
      if (match(ESCAPE) === undefined) return;
      escaped = true;
    }
    if (!escaped) return text.slice(start + 1, at - 1);
    const value = JSON.parse(text.slice(start, at)) as string;
    // Decoded UTF-8 has no surrogates of its own: only an escape can leave one alone.
    if (!value.isWellFormed()) add("JSON-4", "a string has an unpaired surrogate");
    return value;
  };

  /** A member name and its colon. */
  const name = (names: Set<string>): boolean => {
    skip();
    const value = string();
    if (value === undefined) return false;
    if (names.has(value)) add("JSON-3", `an object has two members named ${quote(value)}`);
    names.add(value);
    skip();
    return take(":");
  };

  // Each turn reads one value, then closes the containers it completes.
  for (;;) {
    skip();
    const character = text[at];
    if (character === "{" || character === "[") {
      at++;
      if (open.length === MAX_DEPTH) {
        add("JSON-5", `objects and arrays nest more than ${MAX_DEPTH} deep`);
        return result();
      }
      const names = character === "{" ? new Set<string>() : null;
      open.push(names);
      skip();
      if (!take(names ? "}" : "]")) {
        if (names && !name(names)) return syntax();
        continue;
      }
      open.pop();
    } else if (character === '"') {
      if (string() === undefined) return syntax();
    } else {
      const number = match(NUMBER);
      if (number !== undefined) {
        if (!Number.isFinite(Number(number))) {
          add("JSON-6", "a number is too large for a binary64 value");
        }
      } else if (match(LITERAL) === undefined) {
        return syntax();
      }
    }

    for (;;) {
      skip();
      if (open.length === 0) return at === text.length ? result() : syntax();
      const names = open.at(-1)!;
      if (take(",")) {
        if (names && !name(names)) return syntax();
        break;
      }
      if (!take(names ? "}" : "]")) return syntax();
      open.pop();
    }
  }
}
