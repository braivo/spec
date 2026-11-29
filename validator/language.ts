/** LANG-1: the syntax of RFC 5646 section 2.1, without the subtag registry. */

const ALPHA = "[A-Za-z]";
const DIGIT = "[0-9]";
const ALNUM = "[A-Za-z0-9]";

const language = `(?:${ALPHA}{2,3}(?:-${ALPHA}{3}){0,3}|${ALPHA}{4,8})`;
const script = `(?:-${ALPHA}{4})?`;
const region = `(?:-(?:${ALPHA}{2}|${DIGIT}{3}))?`;
const variant = `(?:${ALNUM}{5,8}|${DIGIT}${ALNUM}{3})`;
const singleton = "[0-9A-WY-Za-wy-z]";
const extension = `${singleton}(?:-${ALNUM}{2,8})+`;
const privateUse = `[Xx](?:-${ALNUM}{1,8})+`;

const LANGTAG = new RegExp(
  `^${language}${script}${region}(?<variants>(?:-${variant})*)(?<extensions>(?:-${extension})*)(?:-${privateUse})?$`,
);
const PRIVATE_USE = new RegExp(`^${privateUse}$`);

/** The grandfathered tags. The regular ones other than these also match `langtag`. */
const GRANDFATHERED = new Set(
  `en-gb-oed i-ami i-bnn i-default i-enochian i-hak i-klingon i-lux i-mingo i-navajo i-pwn i-tao
  i-tay i-tsu sgn-be-fr sgn-be-nl sgn-ch-de art-lojban cel-gaulish no-bok no-nyn zh-guoyu
  zh-hakka zh-min zh-min-nan zh-xiang`.split(/\s+/),
);

export function isLanguageTag(tag: string): boolean {
  if (tag.length > 100) return false;
  const parts = LANGTAG.exec(tag)?.groups;
  if (!parts) return PRIVATE_USE.test(tag) || GRANDFATHERED.has(asciiLower(tag));

  const subtags = (text: string) => asciiLower(text).split("-").slice(1);
  const singletons = subtags(parts.extensions!).filter((subtag) => subtag.length === 1);
  return [subtags(parts.variants!), singletons].every((list) => new Set(list).size === list.length);
}

/** Lowercases A to Z alone: Unicode case mapping would let `K` (U+212A) pass for `k`. */
function asciiLower(text: string): string {
  return text.replace(/[A-Z]+/g, (letters) => letters.toLowerCase());
}
