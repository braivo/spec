import { constants, type BigIntStats } from "node:fs";
import { lstat, open, opendir, realpath } from "node:fs/promises";

import { LIMITS } from "./limits";
import { parents, segmentFaults, tooLong, withinPathLimits } from "./paths";
import { quote, type Findings } from "./report";
import { displayPath, Unstable, type Source, type SourceFile } from "./source";

/**
 * Checks the tree of a directory package: stage 1 of CNF-2, without opening a
 * file. Names are read as bytes, no link that is in the tree is followed, and no
 * entry past LIM-1 is examined (PKG-11). Entries can only be opened by path, so
 * changes made meanwhile are detected where possible, not prevented (PKG-12).
 */
export async function openDirectory(root: string, findings: Findings): Promise<Source> {
  const files = new Map<string, SourceFile>();
  const directories: string[] = [];
  /** Directories that are not empty, or that were not listed. */
  const occupied = new Set<string>();
  let entries = 0;

  const top = await realpath(root, { encoding: "buffer" });
  const pending = [{ path: "", at: top, stats: await stat(top, "") }];

  for (let next = pending.pop(); next; next = pending.pop()) {
    const names = await list(next.at, LIMITS.entries - entries, next.path);
    entries += names.length;
    if (entries > LIMITS.entries) {
      findings.fail("LIM-1", `the package has more than ${LIMITS.entries} files and directories`);
      return { files, close: async () => {} };
    }

    for (const name of names.sort((a, b) => a.compare(b))) {
      const segment = name.toString("latin1");
      const path = next.path ? `${next.path}/${segment}` : segment;
      const at = Buffer.concat([next.at, Buffer.from("/"), name]);
      const stats = await stat(at, path);

      for (const fault of segmentFaults(segment)) {
        findings.fail(fault.id, fault.message, displayPath(path));
      }
      const short = withinPathLimits(path);
      if (!short) findings.fail(tooLong.id, tooLong.message, displayPath(path));

      if (stats.isDirectory()) {
        directories.push(path);
        // Nothing below a path that is too long can be valid, and the file
        // system may be unable to name it.
        if (short) pending.push({ path, at, stats });
        else for (const directory of [...parents(path), path]) occupied.add(directory);
      } else if (stats.isFile()) {
        for (const directory of parents(path)) occupied.add(directory);
        files.set(path, directoryFile(at, path, stats));
      } else {
        findings.fail(
          "PKG-10",
          `${quote(displayPath(path))} is ${stats.isSymbolicLink() ? "a symbolic link" : "neither a file nor a directory"}`,
          displayPath(path),
        );
      }
    }
    // Listing a path follows a link put in the directory's place, or in a
    // parent's, after it was examined: then the names above are not the package's.
    const now = await stat(next.at, next.path);
    if (!now.isDirectory() || now.dev !== next.stats.dev || now.ino !== next.stats.ino) {
      throw new Unstable(displayPath(next.path));
    }
  }

  for (const directory of directories) {
    if (!occupied.has(directory) && withinPathLimits(directory)) {
      findings.fail("PKG-4", "the directory holds no file", displayPath(directory));
    }
  }
  return { files, close: async () => {} };
}

/**
 * The names in a directory, no more than one past `budget`. Bun reads the whole
 * listing of one directory before it yields the first name; Node.js streams it.
 */
async function list(at: Buffer, budget: number, path: string): Promise<Buffer[]> {
  const names: Buffer[] = [];
  try {
    // With this encoding Bun yields names, and Node.js yields entries named so.
    const directory = await opendir(at, { encoding: "buffer" as BufferEncoding });
    for await (const entry of directory as AsyncIterable<unknown>) {
      names.push(Buffer.isBuffer(entry) ? entry : (entry as { name: Buffer }).name);
      if (names.length > budget) break;
    }
  } catch (error) {
    throw gone(error) ? new Unstable(displayPath(path)) : error;
  }
  return names;
}

async function stat(at: Buffer, path: string): Promise<BigIntStats> {
  try {
    return await lstat(at, { bigint: true });
  } catch (error) {
    throw gone(error) ? new Unstable(displayPath(path)) : error;
  }
}

/** Whether an error says that an entry is no longer what it was listed as. */
function gone(error: unknown): boolean {
  const { code } = error as NodeJS.ErrnoException;
  return code === "ENOENT" || code === "ENOTDIR" || code === "ELOOP";
}

function directoryFile(at: Buffer, path: string, listed: BigIntStats): SourceFile {
  const unstable = () => new Unstable(displayPath(path));
  /** The listed file itself: a replaced parent directory leads to another inode. */
  const same = (now: BigIntStats) =>
    now.isFile() &&
    now.dev === listed.dev &&
    now.ino === listed.ino &&
    now.size === listed.size &&
    now.mtimeNs === listed.mtimeNs;

  return {
    size: Number(listed.size),
    async read(limit, sink) {
      // O_NONBLOCK: opening a pipe put in the file's place must not hang. Both
      // flags are absent on Windows, where the comparison below still applies.
      const flags = constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0);
      const handle = await open(at, flags).catch((error) => {
        throw gone(error) ? unstable() : error;
      });
      try {
        if (!same(await handle.stat({ bigint: true }))) throw unstable();
        const buffer = Buffer.allocUnsafe(64 * 1024);
        let total = 0;
        for (;;) {
          const { bytesRead } = await handle.read(buffer, 0, buffer.length, null);
          if (bytesRead === 0) break;
          total += bytesRead;
          if (total > limit) return { kind: "limit" };
          sink(buffer.subarray(0, bytesRead));
        }
        if (total !== Number(listed.size) || !same(await handle.stat({ bigint: true }))) {
          throw unstable();
        }
      } finally {
        await handle.close();
      }
    },
  };
}
