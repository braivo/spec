import { quote, type Findings, type Report } from "./report";
import { Unstable } from "./source";

/** Ends a check: this validator cannot judge the version. */
export class UnsupportedVersion extends Error {
  constructor(version: string) {
    super(`format version ${quote(version)} is not supported`);
  }
}

/** The report on a check that records its findings, however it ends. */
export async function judge(findings: Findings, check: () => Promise<void>): Promise<Report> {
  const { warnings } = findings;
  const unsupported = (reason: "version" | "limits", message: string): Report => {
    return { verdict: "unsupported", reason, message, warnings };
  };

  let unjudged: string | undefined;
  try {
    await check();
    unjudged = findings.unchecked;
  } catch (error) {
    if (error instanceof UnsupportedVersion) return unsupported("version", error.message);
    if (!(error instanceof Unstable) && !isResourceError(error)) throw error;
    unjudged = (error as Error).message;
  }
  // A violation that is established stands, whatever stopped the check afterwards:
  // a limit or a resource (CNF-8), or a change to the package (PKG-12).
  if (findings.failed) {
    const { errors, omitted } = findings;
    return { verdict: "invalid", errors, omitted, warnings };
  }
  if (unjudged !== undefined) return unsupported("limits", unjudged);
  return { verdict: "valid", warnings };
}

/** A failure of the system or of the runtime's own limits, not of the validator's logic. */
function isResourceError(error: unknown): boolean {
  if (error instanceof RangeError) {
    return /memory|call stack|array buffer|string length/i.test(error.message);
  }
  const { code, syscall } = (error ?? {}) as NodeJS.ErrnoException;
  return syscall !== undefined || code === "Z_MEM_ERROR" || code === "ERR_MEMORY_ALLOCATION_FAILED";
}
