/**
 * The structural checks of MED-2 to MED-5. They reject wrong types and stubs;
 * they do not, and need not, establish that a file decodes.
 */

export const MEDIA_TYPES = {
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "audio/mpeg": ".mp3",
} as const;

export type MediaType = keyof typeof MEDIA_TYPES;

export interface MediaFault {
  id: "MED-2" | "MED-3" | "MED-4" | "MED-5";
  message: string;
}

const MAX_SIDE = 8192;
const MAX_PIXELS = 25_000_000;

export function checkMedia(type: MediaType, data: Buffer): MediaFault[] {
  if (type === "audio/mpeg") {
    return isMp3(data)
      ? []
      : [{ id: "MED-4", message: "the file is not MP3 as the structural check defines it" }];
  }
  const { fault, width, height } = type === "image/png" ? png(data) : jpeg(data);
  const faults: MediaFault[] = [];
  if (fault !== undefined) {
    faults.push({ id: type === "image/png" ? "MED-2" : "MED-3", message: fault });
  }
  if (
    width !== undefined &&
    height !== undefined &&
    (width < 1 ||
      height < 1 ||
      width > MAX_SIDE ||
      height > MAX_SIDE ||
      width * height > MAX_PIXELS)
  ) {
    faults.push({ id: "MED-5", message: `the image is ${width} by ${height} pixels` });
  }
  return faults;
}

interface Image {
  fault?: string;
  width?: number;
  height?: number;
}

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function png(data: Buffer): Image {
  const image: Image = {};
  const fail = (fault: string) => ({ ...image, fault });
  if (!data.subarray(0, 8).equals(PNG_SIGNATURE)) return fail("the PNG signature is missing");

  let hasData = false;
  for (let at = 8; at < data.length;) {
    // Length, type, data, and CRC.
    if (at + 12 > data.length) return fail("a chunk is cut short");
    const length = data.readUInt32BE(at);
    const end = at + 12 + length;
    if (end > data.length) return fail("a chunk extends past the end of the file");
    const type = data.toString("latin1", at + 4, at + 8);

    if (at === 8) {
      if (type !== "IHDR" || length !== 13) {
        return fail("the first chunk is not an IHDR of length 13");
      }
      image.width = data.readUInt32BE(at + 8);
      image.height = data.readUInt32BE(at + 12);
    }
    if (type === "acTL") return fail("animated PNG is not allowed");
    if (type === "IDAT" && length > 0) hasData = true;
    if (type === "IEND") {
      if (length !== 0 || end !== data.length) {
        return fail("IEND is not an empty chunk that ends the file");
      }
      return hasData ? image : fail("no IDAT chunk holds data");
    }
    at = end;
  }
  return fail("the file does not end in an IEND chunk");
}

function jpeg(data: Buffer): Image {
  const image: Image = {};
  const fail = (fault: string) => ({ ...image, fault });
  if (data[0] !== 0xff || data[1] !== 0xd8) return fail("the file does not start with FF D8");

  let framed = false;
  let at = 2;
  for (;;) {
    if (data[at] !== 0xff) return fail("a marker was expected before the start of scan");
    while (data[at] === 0xff) at++;
    const marker = data[at];
    if (marker === undefined || marker === 0x00) {
      return fail("a marker was expected before the start of scan");
    }
    at++;
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) continue;
    if (marker === 0xd9) return fail("the image ends before a start of scan");

    if (at + 2 > data.length) return fail("a segment extends past the end of the file");
    const length = data.readUInt16BE(at);
    if (length < 2 || at + length > data.length) {
      return fail("a segment is shorter than 2 bytes or extends past the end of the file");
    }
    const frame =
      marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
    if (frame && !framed) {
      if (length < 7) return fail("the frame header is shorter than 7 bytes");
      framed = true;
      image.height = data.readUInt16BE(at + 3);
      image.width = data.readUInt16BE(at + 5);
    }
    at += length;
    if (marker === 0xda) break;
  }
  if (!framed) return fail("no frame header comes before the start of scan");
  // `at` is where the scan segment ends: data must come before the first end marker.
  if (data.indexOf(Buffer.from([0xff, 0xd9]), at) <= at) {
    return fail("the scan segment is not followed by data and then an end of image marker");
  }
  return image;
}

function isMp3(data: Buffer): boolean {
  let frame = 0;
  if (data.toString("latin1", 0, 3) === "ID3") {
    const length = id3Length(data);
    if (length === undefined) return false;
    frame = length;
  }
  // A frame header, then at least 20 more bytes.
  if (frame + 24 > data.length) return false;
  const [sync, second, third] = [data[frame]!, data[frame + 1]!, data[frame + 2]!];
  return (
    sync === 0xff &&
    (second & 0xe0) === 0xe0 &&
    ((second >> 3) & 3) !== 1 &&
    ((second >> 1) & 3) === 1 &&
    third >> 4 !== 0 &&
    third >> 4 !== 15 &&
    ((third >> 2) & 3) !== 3
  );
}

/** The length of the ID3v2 tag at offset 0, or nothing if it is malformed. */
function id3Length(data: Buffer): number | undefined {
  if (data.length < 10) return;
  const version = data[3]!;
  const flags = data[5]!;
  const allowed = ({ 2: 0xc0, 3: 0xe0, 4: 0xf0 } as Record<number, number>)[version];
  if (allowed === undefined || data[4] === 0xff || flags & ~allowed) return;
  let size = 0;
  for (const byte of data.subarray(6, 10)) {
    if (byte >= 0x80) return;
    size = size * 128 + byte;
  }
  const end = 10 + size;
  if (version !== 4 || !(flags & 0x10)) return end;
  const footer = data.subarray(end, end + 10);
  const valid =
    footer.length === 10 &&
    footer.toString("latin1", 0, 3) === "3DI" &&
    footer.subarray(3).equals(data.subarray(3, 10));
  return valid ? end + 10 : undefined;
}
