/** Archives: the ZIP profile, the tree rules as an archive can break them, and the check order. */
import { crc32 } from "node:zlib";

import { attaching, content, json, manifest } from "../base";
import { mp3Frame, png } from "../media";
import { compress, descriptor, store, zip, type Entry, type Options } from "../zip";

const MiB = 1024 * 1024;

const document = (name: string, data: string): Entry => ({ name, data });
const MANIFEST = document("manifest.json", json(manifest()));
const CONTENT = document("content.json", json(content()));
const PIXEL: Entry = { name: "assets/a.png", data: png() };
const DECLARING = document(
  "manifest.json",
  json(manifest({ assets: { "assets/a.png": "image/png" } })),
);
const FUTURE = document("manifest.json", json(manifest({ formatVersion: "0.2" })));
const directoryEntry = (name: string, entry: Partial<Entry> = {}): Entry => ({ name, ...entry });

/** A minimal package whose content entry is changed. */
const content_ = (change: Partial<Entry>, options?: Options) =>
  zip([MANIFEST, { ...CONTENT, ...change }], options);
/** A minimal package with more entries. */
const plus = (...entries: Entry[]) => zip([MANIFEST, CONTENT, ...entries]);
const minimal = (options?: Options) => zip([MANIFEST, CONTENT], options);

/** An extra field block. */
function block(id: number, data = Buffer.alloc(0)): Buffer {
  const head = Buffer.alloc(4);
  head.writeUInt16LE(id, 0);
  head.writeUInt16LE(data.length, 2);
  return Buffer.concat([head, data]);
}

const text = CONTENT.data as string;
/** The content document as a Deflate entry with these compressed bytes. */
const deflated = (stream: (data: Buffer) => Buffer, change: Partial<Entry> = {}) =>
  content_({ deflate: stream, ...change });

/** The locator that precedes the end record of a ZIP64 archive. */
const locator = Buffer.concat([Buffer.from("PK\x06\x07"), Buffer.alloc(16)]);

/** A manifest of just over 1 MiB, which compresses to a few kilobytes. */
const hugeManifest = json(manifest()) + " ".repeat(MiB);

/** Assets that declare 31 MiB each and hold one pixel: their sizes add up past LIM-5. */
const declaredHuge = Array.from({ length: 17 }, (_, index) => `assets/a${index}.png`);

export const archives: Record<string, Buffer> = {
  "valid-zip-stored.braivo": zip([DECLARING, CONTENT, PIXEL]),
  "valid-zip-deflate.braivo": zip([
    { ...DECLARING, deflate: true },
    { name: "content.json", data: json(content()) + " ".repeat(2000), deflate: true },
    { ...PIXEL, deflate: store },
  ]),
  "valid-zip-descriptors.braivo": zip([
    { ...DECLARING, descriptor: "signed" },
    { ...CONTENT, descriptor: "unsigned", deflate: true },
    { ...PIXEL, descriptor: "signed", deflate: true },
  ]),
  "valid-zip-directory-entries.braivo": zip([
    // Tools write 10 or 20 for a directory.
    directoryEntry("assets/", { both: { version: 10 }, central: { external: 0x41ed0010 } }),
    directoryEntry("assets/sounds/", { both: { version: 20 } }),
    document("manifest.json", json(manifest({ assets: { "assets/sounds/a.mp3": "audio/mpeg" } }))),
    CONTENT,
    { name: "assets/sounds/a.mp3", data: mp3Frame },
  ]),
  // Timestamps, `version made by`, comments, other attributes, and other extra blocks.
  "valid-zip-ignored-fields.braivo": zip([
    {
      ...MANIFEST,
      local: { time: 1, date: 2, extra: block(0x5455, Buffer.alloc(5)) },
      central: {
        madeBy: 0x033f,
        time: 3,
        date: 4,
        internal: 1,
        // A regular file with every permission, and MS-DOS attributes.
        external: 0x81ff0027,
        comment: Buffer.from("a comment"),
        extra: Buffer.concat([block(0x7875, Buffer.alloc(11)), block(0xcafe)]),
      },
    },
    CONTENT,
  ]),
  // The headers may be listed in any order, and bits 1, 2, and 11 set.
  "valid-zip-order-and-flags.braivo": zip(
    [PIXEL, { ...CONTENT, deflate: true, both: { flags: 0x0806 } }, DECLARING],
    { order: [2, 0, 1] },
  ),
  // ZIP-1 is a recommendation about the name, which does not affect validity.
  "valid-zip-other-name.zip": minimal(),

  "unsupported-version-bad-crc.braivo": zip([FUTURE, { ...CONTENT, both: { crc: 1 } }]),
  "unsupported-version-extra-file.braivo": zip([FUTURE, document("notes.txt", "x")]),

  "pkg-1-empty-archive.braivo": zip([]),
  "pkg-1-no-manifest.braivo": zip([{ ...CONTENT, both: { crc: 1 } }]),
  "pkg-4-empty-directory.braivo": plus(directoryEntry("assets/")),
  "pkg-5-traversal.braivo": plus(document("../escape.txt", "x")),
  "pkg-5-absolute.braivo": plus(document("/etc/passwd", "x")),
  "pkg-5-backslash.braivo": plus(document("assets\\a.png", "x")),
  "pkg-5-empty-segment.braivo": plus(document("assets//a.png", "x")),
  "pkg-5-uppercase.braivo": plus(document("Notes.txt", "x")),
  "pkg-5-trailing-dot.braivo": plus(document("notes.", "x")),
  "pkg-5-non-ascii.braivo": zip([
    MANIFEST,
    CONTENT,
    { name: Buffer.from("café.txt").toString("latin1"), data: "x", both: { flags: 0x0800 } },
  ]),
  "pkg-5-long-segment.braivo": plus(document("a".repeat(65), "x")),
  "pkg-6-device-name.braivo": plus(document("assets/com1.png", "x")),
  "pkg-7-too-many-segments.braivo": plus(document("assets/b/c/d/e/f/g/h/i", "x")),
  "pkg-7-too-long.braivo": plus(
    document(`assets/${["a", "b", "c"].map((c) => c.repeat(64)).join("/")}`, "x"),
  ),
  "pkg-8-duplicate-name.braivo": zip([MANIFEST, CONTENT, CONTENT]),
  "pkg-8-duplicate-directory.braivo": zip([
    directoryEntry("assets/"),
    directoryEntry("assets/"),
    DECLARING,
    CONTENT,
    PIXEL,
  ]),
  "pkg-8-file-and-directory.braivo": plus(
    document("assets/map", "x"),
    document("assets/map/tile", "x"),
  ),

  "zip-2-end-disk.braivo": minimal({ end: { disk: 1 } }),
  "zip-2-entry-disk.braivo": content_({ central: { disk: 1 } }),

  "zip-3-comment.braivo": minimal({ comment: Buffer.from("a comment") }),
  "zip-3-trailing-byte.braivo": minimal({ suffix: Buffer.alloc(1) }),
  "zip-3-too-short.braivo": Buffer.from("PK\x05\x06"),
  "zip-3-not-zip.braivo": Buffer.from("This is a text file, not an archive.\n"),

  "zip-4-prefix.braivo": minimal({ prefix: Buffer.from("#!/bin/sh\n") }),
  "zip-4-gap.braivo": content_({ after: Buffer.alloc(3) }),
  "zip-4-hidden-record.braivo": zip([
    MANIFEST,
    { name: "hidden.txt", data: "x", hidden: true },
    CONTENT,
  ]),
  "zip-4-count.braivo": minimal({ end: { count: 3, onDisk: 3 } }),
  "zip-4-counts-differ.braivo": minimal({ end: { onDisk: 1 } }),
  "zip-4-directory-size.braivo": minimal({ end: { size: 1 } }),
  "zip-4-before-end-record.braivo": minimal({ beforeEnd: Buffer.alloc(4) }),
  "zip-4-same-offset.braivo": content_({ central: { offset: 0 } }),
  "zip-4-not-a-record.braivo": content_({ central: { offset: 1 } }),

  "zip-5-extra-field.braivo": content_({ central: { extra: block(0x0001, Buffer.alloc(8)) } }),
  "zip-5-local-extra-field.braivo": content_({ local: { extra: block(0x0001) } }),
  "zip-5-locator.braivo": minimal({ beforeEnd: locator }),
  "zip-5-entry-count.braivo": minimal({ end: { count: 0xffff, onDisk: 0xffff } }),
  "zip-5-size.braivo": content_({ deflate: true, both: { size: 0xffffffff } }),

  "zip-6-method.braivo": content_({ both: { method: 12, version: 20 } }),
  "zip-6-stored-sizes.braivo": content_({ both: { size: text.length + 1 } }),

  "zip-7-encrypted.braivo": content_({ both: { flags: 0x0001 } }),
  "zip-7-strong-encryption.braivo": content_({ both: { flags: 0x0040 } }),

  "zip-8-headers-differ.braivo": content_({ local: { version: 20 } }),
  "zip-8-deflate-10.braivo": content_({ deflate: true, both: { version: 10 } }),
  "zip-8-stored-45.braivo": content_({ both: { version: 45 } }),
  "zip-8-directory-45.braivo": zip([
    directoryEntry("assets/", { both: { version: 45 } }),
    DECLARING,
    CONTENT,
    PIXEL,
  ]),

  "zip-9-name.braivo": content_({ local: { name: "Content.json" } }),
  "zip-9-crc.braivo": content_({ local: { crc: 1 } }),
  "zip-9-size.braivo": content_({ deflate: true, local: { size: 1 } }),
  // Version 20 suits either method.
  "zip-9-method.braivo": content_({ both: { version: 20 }, local: { method: 8 } }),
  "zip-9-flags.braivo": content_({ local: { flags: 0x0800 } }),

  "zip-10-local-values.braivo": content_({
    descriptor: "signed",
    local: { compressed: text.length, size: text.length },
  }),
  "zip-10-missing.braivo": content_({ descriptor: "signed", after: Buffer.alloc(0) }),
  "zip-10-length.braivo": content_({ descriptor: "signed", after: Buffer.alloc(20) }),
  "zip-10-values.braivo": content_({
    descriptor: "signed",
    after: descriptor(1, text.length, text.length),
  }),
  "zip-10-no-signature.braivo": content_({ descriptor: "signed", after: Buffer.alloc(16) }),
  "zip-10-flag-clear.braivo": content_({
    after: descriptor(crc32(text), text.length, text.length),
  }),

  "zip-11-truncated.braivo": content_({ central: { extra: block(0xcafe).subarray(0, 3) } }),
  "zip-11-overrun.braivo": content_({ local: { extra: Buffer.from([0xfe, 0xca, 9, 0]) } }),
  "zip-11-unicode-path.braivo": content_({ central: { extra: block(0x7075, Buffer.alloc(5)) } }),

  "zip-13-deflated.braivo": zip([
    directoryEntry("assets/", { deflate: true }),
    DECLARING,
    CONTENT,
    PIXEL,
  ]),
  "zip-13-data.braivo": zip([directoryEntry("assets/", { data: "x" }), DECLARING, CONTENT, PIXEL]),

  // Unix modes: a symbolic link, a directory, and a regular file.
  "zip-14-symbolic-link.braivo": content_({ central: { external: 0xa1ff0000 } }),
  "zip-14-file-as-directory.braivo": content_({ central: { external: 0x41ed0000 } }),
  "zip-14-directory-as-file.braivo": zip([
    directoryEntry("assets/", { central: { external: 0x81a40000 } }),
    DECLARING,
    CONTENT,
    PIXEL,
  ]),

  "zip-15-manifest-crc.braivo": zip([{ ...MANIFEST, both: { crc: 1 } }, CONTENT]),
  "zip-15-content-crc.braivo": content_({ both: { crc: 1 } }),
  "zip-15-asset-crc.braivo": zip([DECLARING, CONTENT, { ...PIXEL, both: { crc: 1 } }]),
  "zip-15-undeclared-too.braivo": plus({ name: "notes.txt", data: "x", both: { crc: 1 } }),
  "zip-15-not-deflate.braivo": deflated(() => Buffer.from([0x07, 0xff, 0xff])),
  "zip-15-empty-stream.braivo": deflated(() => Buffer.alloc(0)),
  "zip-15-truncated-stream.braivo": deflated((data) => compress(data).subarray(0, -2)),
  "zip-15-bytes-after-stream.braivo": deflated((data) =>
    Buffer.concat([compress(data), Buffer.alloc(1)]),
  ),
  "zip-15-second-stream.braivo": deflated((data) => Buffer.concat([store(data), store(data)])),
  "zip-15-longer.braivo": deflated(compress, { both: { size: text.length - 1 } }),
  "zip-15-shorter.braivo": deflated(compress, { both: { size: text.length + 1 } }),
  // Two megabytes of data in an entry that declares ten bytes.
  "zip-15-bomb.braivo": content_({
    data: " ".repeat(2 * MiB),
    deflate: true,
    both: { size: 10 },
  }),
  "zip-15-manifest-longer.braivo": zip([
    { name: "manifest.json", data: hugeManifest, deflate: true, both: { size: 100 } },
    CONTENT,
  ]),

  "lim-2-archive.braivo": zip([
    { name: "manifest.json", data: hugeManifest, deflate: true },
    CONTENT,
  ]),
  // Sizes over a limit are refused as declared, before the data is read.
  "lim-3-declared.braivo": content_({ deflate: true, both: { size: 16 * MiB + 1, crc: 1 } }),
  // The file set is checked too, but the broken data of the extra file is not read.
  "stage-4-size-before-data.braivo": zip([
    MANIFEST,
    { ...CONTENT, deflate: true, both: { size: 16 * MiB + 1 } },
    { name: "notes.txt", data: "x", both: { crc: 1 } },
  ]),
  // In stage 2 the limit applies to the bytes there are, which are few.
  "zip-15-manifest-shorter.braivo": zip([
    { ...MANIFEST, deflate: true, both: { size: MiB + 1 } },
    CONTENT,
  ]),
  "lim-4-declared.braivo": zip([
    DECLARING,
    CONTENT,
    { ...PIXEL, deflate: true, both: { size: 32 * MiB + 1 } },
  ]),
  "lim-5-declared.braivo": zip([
    document(
      "manifest.json",
      json(manifest({ assets: Object.fromEntries(declaredHuge.map((a) => [a, "image/png"])) })),
    ),
    CONTENT,
    ...declaredHuge.map((name) => ({ ...PIXEL, name, deflate: true, both: { size: 31 * MiB } })),
  ]),

  // The check order: each stage ends the check when it fails.
  "stage-1-before-version.braivo": zip([FUTURE, { ...CONTENT, both: { method: 12 } }]),
  "stage-2-before-version.braivo": zip([{ ...FUTURE, both: { crc: 1 } }, CONTENT]),
  "stage-1-before-manifest.braivo": zip([
    { name: "manifest.json", data: "not JSON" },
    CONTENT,
    document("Notes.txt", "x"),
  ]),
  "stage-2-before-content.braivo": zip([
    { name: "manifest.json", data: "not JSON" },
    { ...CONTENT, both: { crc: 1 } },
  ]),

  // An attachment of a file that only an archive's directory entry names.
  "pkg-2-asset-is-directory.braivo": zip([
    DECLARING,
    document("content.json", json(attaching({ asset: "assets/a.png", alt: "" }))),
    { name: "assets/a.png/b", data: "x" },
  ]),
};
