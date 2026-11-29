/** A violated requirement, or an unmet recommendation. */
export interface Diagnostic {
  /** The requirement identifier, such as `PKG-3`. */
  id: string;
  message: string;
  /** The file or directory in the package; absent when the package as a whole is meant. */
  path?: string;
  /** A JSON Pointer (RFC 6901) into the document at `path`. */
  pointer?: string;
}

/** The verdict on a package (CNF-3). Warnings never change it (CNF-5). */
export type Report = { warnings: Diagnostic[] } & (
  | { verdict: "valid" }
  /** `errors` is never empty. `omitted` counts the violations beyond those listed. */
  | { verdict: "invalid"; errors: Diagnostic[]; omitted: number }
  /** `limits` stands for the limits or resources of this validator (CNF-8). */
  | { verdict: "unsupported"; reason: "version" | "limits"; message: string }
);

/** Bounds the report on a package with a violation in every record. */
const MAX_ERRORS = 1000;

export class Findings {
  readonly errors: Diagnostic[] = [];
  readonly warnings: Diagnostic[] = [];
  omitted = 0;
  /** Why a requirement went unchecked, if one did: then the package is not shown valid. */
  unchecked: string | undefined;

  get failed(): boolean {
    return this.errors.length > 0;
  }

  fail(id: string, message: string, path?: string, pointer?: string): void {
    if (this.errors.length < MAX_ERRORS) this.errors.push(diagnostic(id, message, path, pointer));
    else this.omitted++;
  }

  warn(id: string, message: string, path?: string): void {
    this.warnings.push(diagnostic(id, message, path));
  }
}

function diagnostic(id: string, message: string, path?: string, pointer?: string): Diagnostic {
  return {
    id,
    message,
    ...(path === undefined ? {} : { path }),
    ...(pointer === undefined ? {} : { pointer }),
  };
}

/** A string from a package, shortened and quoted for a message. */
export function quote(value: string): string {
  return JSON.stringify(value.length > 80 ? `${value.slice(0, 80)}…` : value);
}
