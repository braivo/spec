/** The smallest media files that pass the structural checks, and parts to break them. */
import { crc32 } from "node:zlib";

const bytes = (...values: number[]) => Buffer.from(values);

function int(value: number, length: number): Buffer {
  const buffer = Buffer.alloc(length);
  buffer.writeUIntBE(value, 0, length);
  return buffer;
}

export function chunk(type: string, data: Buffer = Buffer.alloc(0)): Buffer {
  const body = Buffer.concat([Buffer.from(type, "latin1"), data]);
  return Buffer.concat([int(data.length, 4), body, int(crc32(body), 4)]);
}

export const PNG_SIGNATURE = bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);

/** An 8-bit grayscale header. */
export const header = (width = 1, height = 1) =>
  chunk("IHDR", Buffer.concat([int(width, 4), int(height, 4), bytes(8, 0, 0, 0, 0)]));

/** The image data of one black pixel: a zlib stream of one uncompressed block. */
export const imageData = chunk(
  "IDAT",
  bytes(0x78, 0x01, 0x01, 0x02, 0x00, 0xfd, 0xff, 0x00, 0x00, 0x00, 0x02, 0x00, 0x01),
);

export const end = chunk("IEND");

export const pngFile = (...chunks: Buffer[]) => Buffer.concat([PNG_SIGNATURE, ...chunks]);

/** One black pixel; other dimensions make a file that only passes the structural check. */
export const png = (width = 1, height = 1) => pngFile(header(width, height), imageData, end);

export const segment = (marker: number, data: Buffer, length = data.length + 2) =>
  Buffer.concat([bytes(0xff, marker), int(length, 2), data]);

export const START = bytes(0xff, 0xd8);
export const END_OF_IMAGE = bytes(0xff, 0xd9);

export const frame = (width = 1, height = 1) =>
  segment(0xc0, Buffer.concat([bytes(8), int(height, 2), int(width, 2), bytes(1, 1, 0x11, 0)]));

export const scan = segment(0xda, bytes(1, 1, 0, 0, 63, 0));

export const jpegFile = (...parts: Buffer[]) => Buffer.concat([START, ...parts]);

export const jpeg = (width = 1, height = 1) =>
  jpegFile(frame(width, height), scan, bytes(0), END_OF_IMAGE);

/** One MPEG-1 Layer III frame of silence: 128 kbit/s at 44.1 kHz, 417 bytes. */
export const mp3Frame = Buffer.concat([bytes(0xff, 0xfb, 0x90, 0x64), Buffer.alloc(413)]);

/** An ID3v2 tag of `size` bytes of padding, with a footer if version 4 flags one. */
export function id3(version: number, flags = 0, size = 16): Buffer {
  const fields = bytes(
    version,
    0,
    flags,
    (size >> 21) & 0x7f,
    (size >> 14) & 0x7f,
    (size >> 7) & 0x7f,
    size & 0x7f,
  );
  const footer = version === 4 && flags & 0x10 ? [Buffer.from("3DI"), fields] : [];
  return Buffer.concat([Buffer.from("ID3"), fields, Buffer.alloc(size), ...footer]);
}
