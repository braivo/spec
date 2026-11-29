import { parseArgs } from "node:util";

import { validate, type Diagnostic, type Report } from "./index";

const USAGE = `Usage: bun validator/cli.ts [--json] <package directory | file.braivo>

Checks a package against the Braivo Learning Format, draft 0.1.

  --json      print the report as JSON
  -h, --help  print this help

Exit code: 0 valid, 1 invalid, 2 unsupported, 3 no verdict (usage or other error).`;

const EXIT = { valid: 0, invalid: 1, unsupported: 2 } as const;
const NO_VERDICT = 3;

/**
 * Text from a package must not control the terminal, or reorder what it shows:
 * controls, format characters, and line separators are written as escapes.
 */
const printable = (text: string): string =>
  text.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\p{Cs}]/gu, (character) =>
    // Both forms are valid in a JSON string.
    Array.from(
      { length: character.length },
      (_, index) => `\\u${character.charCodeAt(index).toString(16).padStart(4, "0")}`,
    ).join(""),
  );

function describe({ id, message, path, pointer }: Diagnostic): string {
  const where = path === undefined ? "" : `${path}${pointer ? `#${pointer}` : ""}: `;
  return printable(`${id}  ${where}${message}`);
}

function format(report: Report): string {
  const lines: string[] = [report.verdict];
  if (report.verdict === "invalid") {
    lines.push(...report.errors.map((error) => `  error    ${describe(error)}`));
    if (report.omitted > 0) lines.push(`  and ${report.omitted} more errors`);
  }
  if (report.verdict === "unsupported") {
    const reason =
      report.reason === "version" ? "format version" : "limits or resources of this validator";
    lines[0] = `unsupported (${reason}): ${printable(report.message)}`;
  }
  lines.push(...report.warnings.map((warning) => `  warning  ${describe(warning)}`));
  return lines.join("\n");
}

async function main(args: string[]): Promise<number> {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: { json: { type: "boolean" }, help: { type: "boolean", short: "h" } },
  });
  if (values.help) {
    console.log(USAGE);
    return 0;
  }
  const [path, ...rest] = positionals;
  if (path === undefined || rest.length > 0) throw new Error(`name one package\n\n${USAGE}`);

  const report = await validate(path);
  // JSON.stringify escapes only some controls; each line break here is its own.
  console.log(
    values.json
      ? JSON.stringify(report, null, 2).split("\n").map(printable).join("\n")
      : format(report),
  );
  return EXIT[report.verdict];
}

try {
  // Not `process.exit`, which can cut off output still being written to a pipe.
  process.exitCode = await main(process.argv.slice(2));
} catch (error) {
  console.error((error as Error).message.split("\n").map(printable).join("\n"));
  process.exitCode = NO_VERDICT;
}
