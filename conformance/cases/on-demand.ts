/** Cases too large to commit, and file trees that Git or some file systems cannot hold. */
import { crc32 } from "node:zlib";

import { attaching, content, json, manifest } from "../base";
import { mp3Frame, png } from "../media";
import { zip, type Entry } from "../zip";

const MiB = 1024 * 1024;

export interface Out {
  files(files: Record<string, Buffer | string>): Promise<void>;
  /** Writes the case itself as a file. */
  archive(data: Buffer): Promise<void>;
  directory(path: string): Promise<void>;
  link(target: string, path: string): Promise<void>;
  pipe(path: string): Promise<void>;
  /** Writes a file of the parts, where a number stands for that many zero bytes. */
  sparse(path: string, parts: (Buffer | number)[]): Promise<void>;
}

type Build = (out: Out) => Promise<void>;

const DOCUMENTS = { "manifest.json": json(manifest()), "content.json": json(content()) };
const directory =
  (extra: Record<string, Buffer | string> = {}): Build =>
  (out) =>
    out.files({ ...DOCUMENTS, ...extra });

/** A document padded with spaces to a length. */
const padded = (value: unknown, length: number) => json(value).padEnd(length, " ");

/** The CRC-32 of `length` zero bytes. */
function zeroCrc(length: number): number {
  const zeros = Buffer.alloc(MiB);
  let crc = 0;
  for (let left = length; left > 0; left -= zeros.length) {
    crc = crc32(zeros.subarray(0, Math.min(left, zeros.length)), crc);
  }
  return crc;
}

/** The shortest recording: a frame header and 20 bytes. */
const SHORT_MP3 = mp3Frame.subarray(0, 24);

/** A package of `count` entries: two documents, `assets/`, and recordings in it. */
function entries(count: number) {
  const paths = Array.from({ length: count - 3 }, (_, index) => `assets/${index}.mp3`);
  return {
    "manifest.json": JSON.stringify(
      manifest({ assets: Object.fromEntries(paths.map((path) => [path, "audio/mpeg"])) }),
    ),
    "content.json": json(content()),
    ...Object.fromEntries(paths.map((path) => [path, SHORT_MP3])),
  };
}
const archived = (files: Record<string, Buffer | string>) =>
  zip(Object.entries(files).map(([name, data]): Entry => ({ name, data })));

const records = (count: number) =>
  JSON.stringify(
    content({
      materials: Array.from({ length: count }, (_, index) => ({
        id: `m${index}`,
        body: { text: "A material." },
      })),
    }),
  );

const declaring = (paths: string[]) =>
  json(manifest({ assets: Object.fromEntries(paths.map((path) => [path, "audio/mpeg"])) }));

/** A recording of `size` bytes, nearly all of them zero. */
const recording = (size: number) => [SHORT_MP3, size - SHORT_MP3.length];

/** An archive of exactly `size` bytes, nearly all of them one entry of zeros. */
function largeArchive(size: number): Build {
  return (out) => {
    const build = (zeros: number, crc: number, offset?: number) =>
      zip(
        [
          ...Object.entries(DOCUMENTS).map(([name, data]) => ({ name, data })),
          { name: "zeros.bin", both: { crc, size: zeros, compressed: zeros } },
        ],
        offset === undefined ? {} : { end: { offset } },
      );
    const frame = build(0, 0);
    // The offset of the central directory, in the end record.
    const start = frame.readUInt32LE(frame.length - 6);
    const zeros = size - frame.length;
    const archive = build(zeros, zeroCrc(zeros), start + zeros);
    // The last entry's data goes where its central directory would begin.
    return out.sparse("", [archive.subarray(0, start), zeros, archive.subarray(start)]);
  };
}

export const onDemand: Record<string, Build> = {
  "valid-lim-1-entries": (out) => out.files(entries(1000)),
  "valid-lim-1-entries.braivo": (out) => out.archive(archived(entries(1000))),
  "valid-lim-2-manifest": directory({ "manifest.json": padded(manifest(), MiB) }),
  "valid-lim-3-content": directory({ "content.json": padded(content(), 16 * MiB) }),
  "valid-lim-4-asset": async (out) => {
    await out.files({ ...DOCUMENTS, "manifest.json": declaring(["assets/a.mp3"]) });
    await out.sparse("assets/a.mp3", recording(32 * MiB));
  },
  "valid-cnt-3-records": directory({ "content.json": records(10_000) }),
  "valid-pkg-names": directory({
    "manifest.json": declaring([
      "assets/com10.mp3",
      "assets/console.mp3",
      "assets/a_-.b.c-.mp3",
      `assets/${"a".repeat(60)}.mp3`,
      "assets/b/c/d/e/f/g/h.mp3",
      `assets/${"b".repeat(64)}/${"c".repeat(64)}/${"d".repeat(58)}.mp3`,
    ]),
    "assets/com10.mp3": SHORT_MP3,
    "assets/console.mp3": SHORT_MP3,
    "assets/a_-.b.c-.mp3": SHORT_MP3,
    [`assets/${"a".repeat(60)}.mp3`]: SHORT_MP3,
    "assets/b/c/d/e/f/g/h.mp3": SHORT_MP3,
    [`assets/${"b".repeat(64)}/${"c".repeat(64)}/${"d".repeat(58)}.mp3`]: SHORT_MP3,
  }),

  "lim-1-entries": (out) => out.files(entries(1001)),
  "lim-1-entries.braivo": (out) => out.archive(archived(entries(1001))),
  "lim-1-directories": async (out) => {
    await out.files(DOCUMENTS);
    for (let index = 0; index < 999; index++) await out.directory(`assets/${index}`);
  },
  "lim-2-manifest": directory({ "manifest.json": padded(manifest(), MiB + 1) }),
  "lim-3-content": directory({ "content.json": padded(content(), 16 * MiB + 1) }),
  "lim-4-asset": async (out) => {
    await out.files({ ...DOCUMENTS, "manifest.json": declaring(["assets/a.mp3"]) });
    await out.sparse("assets/a.mp3", recording(32 * MiB + 1));
  },
  "lim-5-total": async (out) => {
    const paths = Array.from({ length: 17 }, (_, index) => `assets/${index}.mp3`);
    await out.files({ ...DOCUMENTS, "manifest.json": declaring(paths) });
    for (const path of paths) await out.sparse(path, recording(31 * MiB));
  },
  "lim-6-archive.braivo": largeArchive(256 * MiB + 1),
  "cnt-3-too-many-records": directory({ "content.json": records(10_001) }),

  // The root itself is not subject to PKG-4: what it lacks is the documents.
  "pkg-1-empty-directory": (out) => out.directory(""),
  "pkg-4-empty-directory": async (out) => {
    await out.files(DOCUMENTS);
    await out.directory("assets");
  },
  "pkg-4-nested-empty-directories": async (out) => {
    await out.files({ ...DOCUMENTS, "manifest.json": declaring(["assets/a.mp3"]) });
    await out.files({ "assets/a.mp3": SHORT_MP3 });
    await out.directory("assets/b/c");
  },
  "pkg-5-ds-store": directory({ ".DS_Store": "x" }),
  "pkg-5-macos-folder": directory({ "__MACOSX/a": "x" }),
  "pkg-5-uppercase": directory({ "Thumbs.db": "x" }),
  "pkg-5-space": directory({ "read me.txt": "x" }),
  "pkg-6-device-name": directory({ "assets/aux.png": png() }),
  "pkg-7-too-many-segments": directory({ "assets/b/c/d/e/f/g/h/i": "x" }),
  "pkg-7-too-long": directory({
    [`assets/${["a", "b", "c"].map((c) => c.repeat(64)).join("/")}`]: "x",
  }),
  "pkg-10-symbolic-link": async (out) => {
    await out.files(DOCUMENTS);
    await out.link("content.json", "copy.json");
  },
  // The documents are reached only through links, which are never followed.
  "pkg-10-linked-content": async (out) => {
    await out.files({ "manifest.json": json(manifest()) });
    await out.link("/dev/zero", "content.json");
  },
  "pkg-10-linked-directory": async (out) => {
    await out.files({ ...DOCUMENTS, "manifest.json": declaring(["assets/a.mp3"]) });
    await out.link("/dev", "assets");
  },
  "pkg-10-broken-link": async (out) => {
    await out.files(DOCUMENTS);
    await out.link("nowhere", "gone");
  },
  "pkg-10-named-pipe": async (out) => {
    await out.files(DOCUMENTS);
    await out.pipe("pipe");
  },
  // A directory package needs no attachment to be checked for its media.
  "valid-attached-in-subdirectory": directory({
    "manifest.json": json(manifest({ assets: { "assets/img/a.png": "image/png" } })),
    "content.json": json(attaching({ asset: "assets/img/a.png", alt: "" })),
    "assets/img/a.png": png(),
  }),
};
