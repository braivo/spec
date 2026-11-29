/**
 * A ZIP writer for test packages. Every field can be overridden, to write
 * archives no ordinary tool would, and the output depends on the input alone.
 */
import { crc32 } from "node:zlib";

/** The fields a local file header and a central directory header share. */
export interface Header {
  version: number;
  flags: number;
  method: number;
  time: number;
  date: number;
  crc: number;
  compressed: number;
  size: number;
  name: string;
  extra: Buffer;
}

export interface CentralHeader extends Header {
  madeBy: number;
  disk: number;
  internal: number;
  external: number;
  offset: number;
  comment: Buffer;
}

export interface Entry {
  /** One byte per character. A name that ends in `/` makes a directory entry. */
  name: string;
  data?: Buffer | string;
  /** Deflate the data with `deflate`; Stored otherwise. */
  deflate?: boolean | ((data: Buffer) => Buffer);
  /** Write the sizes after the data, with or without the signature. */
  descriptor?: "signed" | "unsigned";
  /** Overrides for both headers. */
  both?: Partial<Header>;
  local?: Partial<Header>;
  central?: Partial<CentralHeader>;
  /** The bytes after the data, in place of the descriptor. */
  after?: Buffer;
  /** Write the local record, but no central directory header. */
  hidden?: boolean;
}

export interface Options {
  /** Bytes before the first local record, which the offsets account for. */
  prefix?: Buffer;
  /** Bytes between the central directory and the end record. */
  beforeEnd?: Buffer;
  suffix?: Buffer;
  comment?: Buffer;
  /** The order of the central directory headers, as indexes of the entries. */
  order?: number[];
  end?: Partial<Record<"disk" | "start" | "onDisk" | "count" | "size" | "offset", number>>;
}

/** Packs values little-endian: `[value, bytes]` pairs, or raw bytes. */
function pack(...fields: ([number, 2 | 4] | Buffer)[]): Buffer {
  return Buffer.concat(
    fields.map((field) => {
      if (Buffer.isBuffer(field)) return field;
      const [value, bytes] = field;
      const buffer = Buffer.alloc(bytes);
      buffer.writeUIntLE(value, 0, bytes);
      return buffer;
    }),
  );
}

export function descriptor(crc: number, compressed: number, size: number, signed = true) {
  const values = pack([crc, 4], [compressed, 4], [size, 4]);
  return signed ? Buffer.concat([pack([0x08074b50, 4]), values]) : values;
}

export function zip(entries: Entry[], options: Options = {}): Buffer {
  const parts: Buffer[] = [options.prefix ?? Buffer.alloc(0)];
  let offset = parts[0]!.length;
  const headers: (Buffer | undefined)[] = [];

  for (const entry of entries) {
    const data = Buffer.from(entry.data ?? "");
    const deflate = entry.deflate === true ? compress : entry.deflate;
    const body = deflate ? deflate(data) : data;
    const header: Header = {
      version: deflate || entry.name.endsWith("/") ? 20 : 10,
      flags: entry.descriptor ? 0x0008 : 0,
      method: deflate ? 8 : 0,
      time: 0,
      // 1980-01-01.
      date: 0x21,
      crc: crc32(data),
      compressed: body.length,
      size: data.length,
      name: entry.name,
      extra: Buffer.alloc(0),
      ...entry.both,
    };
    const shared = (h: Header) =>
      pack(
        [h.version, 2],
        [h.flags, 2],
        [h.method, 2],
        [h.time, 2],
        [h.date, 2],
        [h.crc, 4],
        [h.compressed, 4],
        [h.size, 4],
        [h.name.length, 2],
        [h.extra.length, 2],
      );

    const local: Header = {
      ...header,
      ...(header.flags & 0x0008 ? { crc: 0, compressed: 0, size: 0 } : {}),
      ...entry.local,
    };
    const after =
      entry.after ??
      (entry.descriptor
        ? descriptor(header.crc, header.compressed, header.size, entry.descriptor === "signed")
        : Buffer.alloc(0));
    const record = Buffer.concat([
      pack([0x04034b50, 4]),
      shared(local),
      Buffer.from(local.name, "latin1"),
      local.extra,
      body,
      after,
    ]);

    const central: CentralHeader = {
      ...header,
      madeBy: 20,
      disk: 0,
      internal: 0,
      external: 0,
      offset,
      comment: Buffer.alloc(0),
      ...entry.central,
    };
    headers.push(
      entry.hidden
        ? undefined
        : Buffer.concat([
            pack([0x02014b50, 4], [central.madeBy, 2]),
            shared(central),
            pack(
              [central.comment.length, 2],
              [central.disk, 2],
              [central.internal, 2],
              [central.external, 4],
              [central.offset, 4],
            ),
            Buffer.from(central.name, "latin1"),
            central.extra,
            central.comment,
          ]),
    );
    parts.push(record);
    offset += record.length;
  }

  const order = options.order ?? headers.map((_, index) => index);
  const listed = order.flatMap((index) => headers[index] ?? []);
  const directory = Buffer.concat(listed);
  const comment = options.comment ?? Buffer.alloc(0);
  const end = {
    disk: 0,
    start: 0,
    onDisk: listed.length,
    count: listed.length,
    size: directory.length,
    offset,
    ...options.end,
  };
  return Buffer.concat([
    ...parts,
    directory,
    options.beforeEnd ?? Buffer.alloc(0),
    pack(
      [0x06054b50, 4],
      [end.disk, 2],
      [end.start, 2],
      [end.onDisk, 2],
      [end.count, 2],
      [end.size, 4],
      [end.offset, 4],
      [comment.length, 2],
    ),
    comment,
    options.suffix ?? Buffer.alloc(0),
  ]);
}

/**
 * A Deflate stream with one block of fixed Huffman codes that encodes runs of a
 * byte as matches. zlib's output may differ between versions; this cannot.
 */
export function compress(data: Buffer): Buffer {
  const output: number[] = [];
  let bits = 0;
  let count = 0;
  /** Appends `length` bits, least significant first. */
  const write = (value: number, length: number) => {
    bits |= value << count;
    count += length;
    for (; count >= 8; count -= 8, bits >>>= 8) output.push(bits & 0xff);
  };
  /** Huffman codes are written most significant bit first. */
  const code = (value: number, length: number) => {
    for (let bit = length - 1; bit >= 0; bit--) write((value >> bit) & 1, 1);
  };

  // The final block, with fixed codes.
  write(0b011, 3);
  for (let at = 0; at < data.length;) {
    const byte = data[at]!;
    let run = 0;
    while (at > 0 && run < 258 && data[at + run] === data[at - 1]) run++;
    if (run === 258) {
      // Length 258 (symbol 285) at distance 1 (code 0).
      code(0b11000101, 8);
      code(0, 5);
      at += run;
    } else {
      if (byte < 144) code(0x30 + byte, 8);
      else code(0x190 + byte - 144, 9);
      at++;
    }
  }
  code(0, 7);
  write(0, 7);
  return Buffer.from(output);
}

/** A Deflate stream of uncompressed blocks. */
export function store(data: Buffer): Buffer {
  const blocks: Buffer[] = [];
  let at = 0;
  do {
    const block = data.subarray(at, at + 0xffff);
    at += block.length;
    blocks.push(
      Buffer.from([at >= data.length ? 1 : 0]),
      pack([block.length, 2], [block.length ^ 0xffff, 2]),
      block,
    );
  } while (at < data.length);
  return Buffer.concat(blocks);
}
