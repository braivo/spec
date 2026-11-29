/** What the directory and archive forms of a package have in common. */
export interface Source {
  /**
   * The files by path, one character per byte, so that paths compare byte for
   * byte (PKG-9). Complete only if opening the package found no violation.
   */
  readonly files: ReadonlyMap<string, SourceFile>;
  /** Throws {@link Unstable} if the package is seen to have changed (PKG-12). */
  close(): Promise<void>;
}

export interface SourceFile {
  /** The size the file system or the archive declares, which may be false for an archive. */
  readonly size: number;
  /**
   * Streams the file's bytes to `sink`, stopping once they exceed `limit`
   * (PKG-13). Resolves to what is wrong with the data, if anything; the bytes
   * passed to `sink` then mean nothing.
   */
  read(limit: number, sink: (chunk: Buffer) => void): Promise<Fault | undefined>;
}

export type Fault = { kind: "limit" } | { kind: "data"; id: string; message: string };

/** The package changed while it was read, so no verdict on it would be reliable. */
export class Unstable extends Error {
  constructor(path?: string) {
    super(`the package changed while it was read${path === undefined ? "" : `: ${path}`}`);
  }
}

/** A path as text, for messages: paths are held one character per byte. */
export function displayPath(path: string): string {
  return Buffer.from(path, "latin1").toString("utf8");
}
