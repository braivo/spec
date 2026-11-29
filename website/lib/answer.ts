/**
 * Whether a response matches a text activity's answer key, as content/activities.md
 * defines it: the whole response equals a whole accepted answer after both are
 * converted to NFC. Case, accents, punctuation, and white space count.
 */
export function matchesText(response: string, answers: readonly string[]): boolean {
  const normalized = response.normalize("NFC");
  return answers.some((answer) => answer.normalize("NFC") === normalized);
}
