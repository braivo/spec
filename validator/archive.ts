/**
 * The ZIP profile. Records are parsed here because libraries resolve the
 * ambiguities the profile forbids, each in its own way, and hide what is needed
 * to detect them.
 */
import { constants } from "node:fs";
import { open, type FileHandle } from "node:fs/promises";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { crc32, createInflateRaw } from "node:zlib";

import { LIMITS } from "./limits";
import { parents, pathFaults, withinPathLimits } from "./paths";
import { quote, type Findings } from "./report";
import { displayPath, Unstable, type Fault, type Source, type SourceFile } from "./source";

const LOCAL = 0x04034b50;
const CENTRAL = 0x02014b50;
const END = 0x06054b50;
const END64 = 0x06064b50;
const END64_LOCATOR = 0x07064b50;
const DESCRIPTOR = 0x08074b50;

const END_SIZE = 22;
const LOCATOR_SIZE = 20;
const ALL16 = 0xffff;
const ALL32 = 0xffffffff;

const STORED = 0;
const DEFLATE = 8;
/** General purpose bit flags 1, 2, 3, and 11 (ZIP-7). */
const ALLOWED_FLAGS = 0x080e;
const DESCRIPTOR_FLAG = 0x0008;

/** A central directory header, and where its data starts once known. */
interface Entry {
  name: string;
  path: string;
  directory: boolean;
  version: number;
  flags: number;
  method: number;
  crc: number;
  compressed: number;
  size: number;
  offset: number;
  data?: number;
}

/**
 * Opens an archive and checks its container without reading any file's data:
 * stage 1 of CNF-2.
 */
export async function openArchive(file: string, findings: Findings): Promise<Source> {
  // O_NONBLOCK: a pipe put in the file's place must not hang the open.
  const handle = await open(file, constants.O_RDONLY | (constants.O_NONBLOCK ?? 0));
  try {
    const opened = await handle.stat({ bigint: true });
    if (!opened.isFile()) throw new Unstable();
    const length = Number(opened.size);
    const files = new Map<string, SourceFile>();

    if (length > LIMITS.archive) {
      findings.fail("LIM-6", `the archive exceeds ${LIMITS.archive} bytes`);
    } else {
      const directory = await readDirectory(handle, length, findings);
      if (directory) {
        await readLocalRecords(handle, directory.entries, directory.start, findings);
        for (const [path, entry] of directory.files) {
          files.set(path, archiveFile(handle, entry));
        }
      }
    }

    return {
      files,
      async close() {
        const now = await handle.stat({ bigint: true }).finally(() => handle.close());
        if (now.size !== opened.size || now.mtimeNs !== opened.mtimeNs) throw new Unstable();
      },
    };
  } catch (error) {
    await handle.close();
    throw error;
  }
}

async function readAt(handle: FileHandle, position: number, length: number): Promise<Buffer> {
  const buffer = Buffer.allocUnsafe(length);
  for (let done = 0; done < length;) {
    const { bytesRead } = await handle.read(buffer, done, length - done, position + done);
    // The range lay within the file when it was opened.
    if (bytesRead === 0) throw new Unstable();
    done += bytesRead;
  }
  return buffer;
}

/**
 * The end record and the central directory. Nothing if they cannot be followed,
 * or once they prove the archive invalid in a way that leaves the number of
 * entries unbounded: then reading stops.
 */
async function readDirectory(
  handle: FileHandle,
  length: number,
  findings: Findings,
): Promise<{ entries: Entry[]; files: Map<string, Entry>; start: number } | undefined> {
  const noEnd = () =>
    findings.fail(
      "ZIP-3",
      "the file does not end in an end of central directory record without a comment",
    );
  if (length < END_SIZE) return void noEnd();
  const end = await readAt(handle, length - END_SIZE, END_SIZE);
  if (end.readUInt32LE(0) !== END || end.readUInt16LE(20) !== 0) return void noEnd();

  if (end.readUInt16LE(4) !== 0 || end.readUInt16LE(6) !== 0) {
    findings.fail("ZIP-2", "the end record names a disk other than 0");
  }
  const onDisk = end.readUInt16LE(8);
  const count = end.readUInt16LE(10);
  const size = end.readUInt32LE(12);
  const start = end.readUInt32LE(16);
  const zip64 = () => findings.fail("ZIP-5", "the archive uses ZIP64");
  if (onDisk === ALL16 || count === ALL16 || size === ALL32 || start === ALL32) {
    return void zip64();
  }

  if (start + size !== length - END_SIZE) {
    const at = length - END_SIZE - LOCATOR_SIZE;
    if (at >= 0 && (await readAt(handle, at, 4)).readUInt32LE(0) === END64_LOCATOR) {
      return void zip64();
    }
    findings.fail("ZIP-4", "the central directory does not end where the end record begins");
    return;
  }

  // The counts are claims: they stop the reading early, and bound nothing.
  const claimed = Math.max(onDisk, count);
  const span = windowed(handle, start, size);
  const tree = new Tree(findings);
  const entries: Entry[] = [];
  for (let at = 0; at < size;) {
    const signature = at + 4 <= size ? (await span(at, 4)).readUInt32LE(0) : 0;
    if (signature === END64 || signature === END64_LOCATOR) return void zip64();
    if (signature !== CENTRAL || at + 46 > size) {
      findings.fail("ZIP-4", "the central directory holds something other than file headers");
      return;
    }
    const fixed = await span(at, 46);
    const nameLength = fixed.readUInt16LE(28);
    const extraLength = fixed.readUInt16LE(30);
    const next = at + 46 + nameLength + extraLength + fixed.readUInt16LE(32);
    if (next > size) {
      findings.fail("ZIP-4", "a central directory header extends past the central directory");
      return;
    }
    if (entries.length === claimed) {
      findings.fail("ZIP-4", `the central directory has more headers than counted: ${claimed}`);
      return;
    }

    const header = await span(at, 46 + nameLength + extraLength);
    const name = header.toString("latin1", 46, 46 + nameLength);
    const isDirectory = name.endsWith("/");
    const entry: Entry = {
      name,
      path: isDirectory ? name.slice(0, -1) : name,
      directory: isDirectory,
      version: header.readUInt16LE(6),
      flags: header.readUInt16LE(8),
      method: header.readUInt16LE(10),
      crc: header.readUInt32LE(16),
      compressed: header.readUInt32LE(20),
      size: header.readUInt32LE(24),
      offset: header.readUInt32LE(42),
    };
    checkHeader(
      entry,
      {
        disk: header.readUInt16LE(34),
        // Bits 12 to 15 of the upper half of the external attributes.
        type: header.readUInt32LE(38) >>> 28,
        extra: header.subarray(46 + nameLength),
      },
      findings,
    );
    if (!tree.add(entry)) return;
    entries.push(entry);
    at = next;
  }

  if (onDisk !== entries.length || count !== entries.length) {
    findings.fail(
      "ZIP-4",
      `the end record counts ${onDisk} and ${count} entries; the central directory has ${entries.length}`,
    );
  }
  tree.checkEmpty();
  return { entries, files: tree.files, start };
}

/**
 * Reads ranges of the `size` bytes at `start`, a block at a time. A range is
 * valid until the next is asked for.
 */
function windowed(handle: FileHandle, start: number, size: number) {
  let block: Buffer = Buffer.alloc(0);
  let from = 0;
  return async (at: number, length: number): Promise<Buffer> => {
    if (at < from || at + length > from + block.length) {
      from = at;
      block = await readAt(handle, start + at, Math.min(size - at, Math.max(length, 64 * 1024)));
    }
    return block.subarray(at - from, at - from + length);
  };
}

/** The requirements a central directory header can violate by itself. */
function checkHeader(
  entry: Entry,
  { disk, type, extra }: { disk: number; type: number; extra: Buffer },
  findings: Findings,
): void {
  const path = displayPath(entry.name);
  const fail = (id: string, message: string) => findings.fail(id, message, path);

  if (disk !== 0) fail("ZIP-2", "the entry starts on a disk other than 0");
  if (entry.compressed === ALL32 || entry.size === ALL32 || entry.offset === ALL32) {
    fail("ZIP-5", "a size or offset has all bits set, which means ZIP64");
  }
  checkExtra(extra, path, findings);
  if (entry.method !== STORED && entry.method !== DEFLATE) {
    fail("ZIP-6", `compression method ${entry.method} is neither Stored nor Deflate`);
  }
  if (entry.method === STORED && entry.compressed !== entry.size) {
    fail("ZIP-6", "a Stored entry declares different compressed and uncompressed sizes");
  }
  if (entry.flags & ~ALLOWED_FLAGS) {
    fail("ZIP-7", "a general purpose bit flag other than 1, 2, 3, and 11 is set");
  }
  if (entry.method === DEFLATE && entry.version !== 20) {
    fail("ZIP-8", "a Deflate entry needs version 20 to extract");
  }
  if (entry.method === STORED && (entry.version < 10 || entry.version > 20)) {
    fail("ZIP-8", "a Stored entry needs a version from 10 to 20 to extract");
  }
  if (entry.directory && (entry.method !== STORED || entry.crc || entry.compressed || entry.size)) {
    fail("ZIP-13", "a directory entry must be Stored, with a CRC-32 and sizes of 0");
  }
  if (type !== 0 && type !== (entry.directory ? 0x4 : 0x8)) {
    fail("ZIP-14", `Unix file type 0x${type.toString(16)} does not match the entry`);
  }
}

function checkExtra(extra: Buffer, path: string, findings: Findings): void {
  for (let at = 0; at < extra.length;) {
    if (at + 4 > extra.length || at + 4 + extra.readUInt16LE(at + 2) > extra.length) {
      findings.fail("ZIP-11", "an extra field is not a sequence of complete blocks", path);
      return;
    }
    const id = extra.readUInt16LE(at);
    if (id === 0x0001) findings.fail("ZIP-5", "the entry has a ZIP64 extra field", path);
    if (id === 0x7075) findings.fail("ZIP-11", "the entry has a Unicode Path extra field", path);
    at += 4 + extra.readUInt16LE(at + 2);
  }
}

/**
 * Checks that the local records, their data, and their descriptors fill the file
 * from offset 0 to the central directory, and that each agrees with its header.
 */
async function readLocalRecords(
  handle: FileHandle,
  entries: Entry[],
  directoryStart: number,
  findings: Findings,
): Promise<void> {
  // ZIP64 placeholders, reported already, place nothing: there is no layout to check.
  if (entries.some(({ offset, compressed }) => offset === ALL32 || compressed === ALL32)) return;

  const ordered = entries.toSorted((a, b) => a.offset - b.offset);
  if ((ordered[0]?.offset ?? directoryStart) !== 0) {
    findings.fail("ZIP-4", "bytes precede the first local record");
  }

  for (const [index, entry] of ordered.entries()) {
    const path = displayPath(entry.name);
    const fail = (id: string, message: string) => findings.fail(id, message, path);
    const next = ordered[index + 1]?.offset ?? directoryStart;

    if (entry.offset + 30 > directoryStart) {
      fail("ZIP-4", "the local record does not lie before the central directory");
      continue;
    }
    const header = await readAt(handle, entry.offset, 30);
    if (header.readUInt32LE(0) !== LOCAL) {
      fail("ZIP-4", "no local file header is at the offset the central directory gives");
      continue;
    }
    const nameLength = header.readUInt16LE(26);
    const extraLength = header.readUInt16LE(28);
    const data = entry.offset + 30 + nameLength + extraLength;
    if (data > directoryStart) {
      fail("ZIP-4", "the local file header extends into the central directory");
      continue;
    }
    const variable = await readAt(handle, entry.offset + 30, nameLength + extraLength);
    const name = variable.toString("latin1", 0, nameLength);
    checkExtra(variable.subarray(nameLength), path, findings);

    const version = header.readUInt16LE(4);
    const flags = header.readUInt16LE(6);
    const method = header.readUInt16LE(8);
    const crc = header.readUInt32LE(14);
    const compressed = header.readUInt32LE(18);
    const size = header.readUInt32LE(22);

    if (compressed === ALL32 || size === ALL32) {
      fail("ZIP-5", "a local size has all bits set, which means ZIP64");
    }
    if (version !== entry.version) {
      fail("ZIP-8", "the two headers differ in the version needed to extract");
    }
    if (name !== entry.name) fail("ZIP-9", `the local header names ${quote(displayPath(name))}`);
    if (method !== entry.method) fail("ZIP-9", "the two headers differ in compression method");
    if (flags !== entry.flags) {
      fail("ZIP-9", "the two headers differ in general purpose bit flags");
    }

    const end = data + entry.compressed;
    if (end > next) {
      fail("ZIP-4", "the local record overlaps what follows it");
      continue;
    }
    entry.data = data;

    if (entry.flags & DESCRIPTOR_FLAG) {
      if (crc || compressed || size) {
        fail("ZIP-10", "the local header must hold zeros when a data descriptor follows");
      }
      if (!(await isDescriptor(handle, end, next - end, entry))) {
        fail("ZIP-10", "no data descriptor with the central header's values follows the data");
      }
    } else {
      if (crc !== entry.crc || compressed !== entry.compressed || size !== entry.size) {
        fail("ZIP-9", "the two headers differ in CRC-32 or sizes");
      }
      if (next > end) {
        fail("ZIP-4", `${next - end} bytes that belong to no record follow the data`);
        if (await isDescriptor(handle, end, next - end, entry)) {
          fail("ZIP-10", "a data descriptor follows although bit 3 is clear");
        }
      }
    }
  }
}

/** Whether the `length` bytes at `position` are the descriptor of `entry`. */
async function isDescriptor(
  handle: FileHandle,
  position: number,
  length: number,
  entry: Entry,
): Promise<boolean> {
  if (length !== 12 && length !== 16) return false;
  const bytes = await readAt(handle, position, length);
  if (length === 16 && bytes.readUInt32LE(0) !== DESCRIPTOR) return false;
  const values = length - 12;
  return (
    bytes.readUInt32LE(values) === entry.crc &&
    bytes.readUInt32LE(values + 4) === entry.compressed &&
    bytes.readUInt32LE(values + 8) === entry.size
  );
}

/**
 * The tree that entry names describe, with the directories their paths imply.
 * It is built as the names are read: each adds a path or ends the reading, so
 * LIM-1 bounds the number of headers examined and kept.
 */
class Tree {
  readonly files = new Map<string, Entry>();
  private readonly directories = new Set<string>();
  private readonly occupied = new Set<string>();
  private readonly names = new Set<string>();

  constructor(private readonly findings: Findings) {}

  /** Whether to go on: not after a repeated or colliding path, nor past LIM-1. */
  add(entry: Entry): boolean {
    const path = displayPath(entry.name);
    for (const fault of pathFaults(entry.path)) {
      this.findings.fail(fault.id, fault.message, path);
    }
    if (this.names.has(entry.name)) {
      this.findings.fail("PKG-8", "two records have this name", path);
      return false;
    }
    this.names.add(entry.name);

    const holding = parents(entry.path);
    for (const directory of entry.directory ? [...holding, entry.path] : holding) {
      if (this.files.has(directory)) return this.collision(directory);
      this.directories.add(directory);
    }
    if (!entry.directory) {
      if (this.directories.has(entry.path)) return this.collision(entry.path);
      this.files.set(entry.path, entry);
      for (const directory of holding) this.occupied.add(directory);
    }
    if (this.files.size + this.directories.size > LIMITS.entries) {
      this.findings.fail(
        "LIM-1",
        `the package has more than ${LIMITS.entries} files and directories`,
      );
      return false;
    }
    return true;
  }

  /** PKG-4, once every entry is known. */
  checkEmpty(): void {
    for (const directory of this.directories) {
      if (!this.occupied.has(directory) && withinPathLimits(directory)) {
        this.findings.fail("PKG-4", "the directory holds no file", displayPath(directory));
      }
    }
  }

  private collision(path: string): false {
    this.findings.fail("PKG-8", "the path is both a file and a directory", displayPath(path));
    return false;
  }
}

/** How a Deflate stream fails; any other error is the validator's own. */
const CORRUPT = new Set([
  "Z_DATA_ERROR",
  "Z_BUF_ERROR",
  "Z_NEED_DICT",
  // Input remains after the end of the stream.
  "ABORT_ERR",
  "ERR_STREAM_PREMATURE_CLOSE",
]);

class Overflow extends Error {}

function archiveFile(handle: FileHandle, entry: Entry): SourceFile {
  return {
    size: entry.size,
    async read(limit, sink): Promise<Fault | undefined> {
      // Stage 1 found where the data of every entry starts, or the package failed it.
      const start = entry.data!;
      const corrupt = (message: string): Fault => ({ kind: "data", id: "ZIP-15", message });
      // ZIP-16: nothing past the declared size, nor past the limit, is produced.
      const most = Math.min(entry.size, limit);
      let length = 0;
      let crc = 0;
      const accept = (chunk: Buffer) => {
        length += chunk.length;
        if (length > most) throw new Overflow();
        crc = crc32(chunk, crc);
        sink(chunk);
      };
      async function* compressed() {
        // Small steps keep the output of one step, and so the memory used, small.
        for (let at = 0; at < entry.compressed; at += 16 * 1024) {
          yield await readAt(handle, start + at, Math.min(16 * 1024, entry.compressed - at));
        }
      }

      try {
        if (entry.method === STORED) {
          for await (const chunk of compressed()) accept(chunk);
        } else {
          const inflate = createInflateRaw();
          await pipeline(Readable.from(compressed()), inflate, async (output) => {
            for await (const chunk of output) accept(chunk as Buffer);
          });
          if (inflate.bytesWritten !== entry.compressed) {
            return corrupt("the Deflate stream ends before the compressed data does");
          }
        }
      } catch (error) {
        if (error instanceof Overflow) {
          return limit < entry.size
            ? { kind: "limit" }
            : corrupt("the data is longer than the declared uncompressed size");
        }
        if (!CORRUPT.has((error as NodeJS.ErrnoException).code ?? "")) throw error;
        return corrupt("the data does not decompress as one Deflate stream");
      }
      if (length !== entry.size) {
        return corrupt("the data is shorter than the declared uncompressed size");
      }
      if (crc !== entry.crc) return corrupt("the CRC-32 of the data is not the declared one");
    },
  };
}
