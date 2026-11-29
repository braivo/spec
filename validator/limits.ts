const MiB = 1024 * 1024;

/** The limits of the format (LIM-1 to LIM-6). This validator enforces none lower. */
export const LIMITS = {
  /** LIM-1: files and directories. */
  entries: 1000,
  /** LIM-2 */
  manifest: 1 * MiB,
  /** LIM-3 */
  content: 16 * MiB,
  /** LIM-4 */
  asset: 32 * MiB,
  /** LIM-5 */
  total: 512 * MiB,
  /** LIM-6 */
  archive: 256 * MiB,
} as const;

/**
 * This validator's own limit (CNF-8): the characters of text it parses as
 * Markdown to look for images. Only text containing `![` is parsed. The parser
 * takes quadratic time on crafted input, so that a small archive could otherwise
 * keep it busy for minutes; this bounds it to seconds.
 */
export const MARKDOWN_BUDGET = 2_000_000;
