/** Decimal strings (ACT-11), compared exactly: never through binary floating point. */

const DECIMAL = /^-?(0|[1-9][0-9]*)(\.[0-9]+)?$/;
const MAX_LENGTH = 40;

export function isDecimal(text: string): boolean {
  return text.length <= MAX_LENGTH && DECIMAL.test(text);
}

/** The sign of `a − b`, for two decimal strings. */
export function compareDecimals(a: string, b: string): -1 | 0 | 1 {
  const x = scaled(a);
  const y = scaled(b);
  return x < y ? -1 : x > y ? 1 : 0;
}

/** The value in units of 10⁻⁴⁰, which no decimal string is finer than. `-0` is 0. */
function scaled(text: string): bigint {
  const [integer, fraction = ""] = text.split(".");
  return BigInt(integer! + fraction.padEnd(MAX_LENGTH, "0"));
}
