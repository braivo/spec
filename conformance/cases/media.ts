/** Directory packages with binary files: media, attachments, and bytes that are not text. */
import { attaching, content, json, manifest } from "../base";
import type { Case } from "../generate";
import {
  chunk,
  end,
  END_OF_IMAGE,
  frame,
  header,
  id3,
  imageData,
  jpeg,
  jpegFile,
  mp3Frame,
  png,
  PNG_SIGNATURE,
  pngFile,
  scan,
  segment,
  START,
} from "../media";

const TYPES = { png: "image/png", jpg: "image/jpeg", mp3: "audio/mpeg" } as const;

/** A package with these assets, declared by their extensions and attached to nothing. */
function assets(files: Record<string, Buffer>, documents = content()) {
  const declared = Object.fromEntries(
    Object.keys(files).map((path) => [path, TYPES[path.split(".").at(-1) as keyof typeof TYPES]]),
  );
  return {
    "manifest.json": json(manifest({ assets: declared })),
    "content.json": json(documents),
    ...files,
  };
}

/** A package with one image and one recording, and one material that attaches `list`. */
const attached = (...list: unknown[]) =>
  assets({ "assets/a.png": png(), "assets/b.mp3": mp3Frame }, attaching(...list));

const IMAGE = { asset: "assets/a.png", alt: "A black pixel." };
const AUDIO = { asset: "assets/b.mp3", transcript: "Silence." };

const bytes = (...values: number[]) => Buffer.from(values);
const badImage = (data: Buffer) => assets({ "assets/a.png": data });
const badJpeg = (data: Buffer) => assets({ "assets/a.jpg": data });
const badAudio = (data: Buffer) => assets({ "assets/a.mp3": data });
/** The frame with one byte of its header changed. */
function frameWith(offset: number, value: number): Buffer {
  const changed = Buffer.from(mp3Frame);
  changed[offset] = value;
  return changed;
}
/** An ID3 tag with one byte of its header changed, before a frame. */
function tagWith(offset: number, value: number, version = 3): Buffer {
  const tag = id3(version);
  tag[offset] = value;
  return Buffer.concat([tag, mp3Frame]);
}

export const media: Record<string, Case> = {
  "valid-media": assets(
    {
      "assets/a.png": png(),
      "assets/b.jpg": jpeg(),
      "assets/c.mp3": mp3Frame,
      // No record attaches the assets below.
      "assets/unused.png": pngFile(
        header(),
        chunk("tEXt", Buffer.from("Comment\0ignored")),
        chunk("IDAT"),
        imageData,
        end,
      ),
    },
    attaching(
      { asset: "assets/a.png", alt: "A black pixel." },
      { asset: "assets/b.jpg", alt: "" },
      { asset: "assets/c.mp3", transcript: "Silence.", language: "it" },
    ),
  ),
  "valid-media-variants": assets({
    "assets/largest.png": png(8192, 3051),
    "assets/square.png": png(5000, 5000),
    "assets/tall.jpg": jpeg(1, 8192),
    // An application segment, fill bytes, a restart marker, and a progressive frame.
    "assets/segments.jpg": jpegFile(
      segment(0xe0, Buffer.from("JFIF\0")),
      bytes(0xff, 0xff),
      segment(0xc4, bytes(0)),
      bytes(0xff, 0xd0, 0xff, 0x01),
      segment(0xc2, bytes(8, 0, 1, 0, 1, 1, 1, 0x11, 0)),
      scan,
      bytes(0),
      END_OF_IMAGE,
      bytes(0),
    ),
    "assets/id3v22.mp3": Buffer.concat([id3(2, 0xc0), mp3Frame]),
    "assets/id3v23.mp3": Buffer.concat([id3(3, 0xe0, 200), mp3Frame]),
    "assets/id3v24-footer.mp3": Buffer.concat([id3(4, 0xf0), mp3Frame]),
    // MPEG-2.5, and no more than the 20 bytes after the header.
    "assets/shortest.mp3": Buffer.concat([bytes(0xff, 0xe3, 0x18, 0x00), Buffer.alloc(20)]),
  }),

  "med-1-mismatch": {
    "manifest.json": json(manifest({ assets: { "assets/a.jpg": "image/png" } })),
    "content.json": json(content()),
    "assets/a.jpg": png(),
  },
  "med-2-not-png": badImage(jpeg()),
  "med-2-header-only": badImage(pngFile(header())),
  "med-2-short-header": badImage(pngFile(chunk("IHDR", Buffer.alloc(12)), imageData, end)),
  "med-2-header-not-first": badImage(
    pngFile(chunk("gAMA", Buffer.alloc(4)), header(), imageData, end),
  ),
  "med-2-empty-data": badImage(pngFile(header(), chunk("IDAT"), end)),
  "med-2-no-end": badImage(pngFile(header(), imageData)),
  "med-2-after-end": badImage(Buffer.concat([png(), bytes(0)])),
  "med-2-end-with-data": badImage(pngFile(header(), imageData, chunk("IEND", bytes(0)))),
  "med-2-animated": badImage(pngFile(header(), chunk("acTL", Buffer.alloc(8)), imageData, end)),
  "med-2-chunk-overrun": badImage(
    Buffer.concat([
      PNG_SIGNATURE,
      header(),
      imageData,
      bytes(0, 0, 1, 0),
      Buffer.from("IEND"),
      bytes(0, 0, 0, 0),
    ]),
  ),

  "med-3-not-jpeg": badJpeg(png()),
  "med-3-no-frame": badJpeg(jpegFile(scan, bytes(0), END_OF_IMAGE)),
  "med-3-frame-after-scan": badJpeg(jpegFile(scan, frame(), bytes(0), END_OF_IMAGE)),
  "med-3-no-scan": badJpeg(jpegFile(frame(), END_OF_IMAGE, scan, bytes(0), END_OF_IMAGE)),
  "med-3-no-end": badJpeg(jpegFile(frame(), scan, bytes(0))),
  // The end marker must follow the scan segment by at least one byte.
  "med-3-end-at-once": badJpeg(jpegFile(frame(), scan, END_OF_IMAGE)),
  // The first end marker is the one that counts, whatever follows it.
  "med-3-two-end-markers": badJpeg(jpegFile(frame(), scan, END_OF_IMAGE, END_OF_IMAGE)),
  "med-3-stray-byte": badJpeg(jpegFile(frame(), bytes(0), scan, bytes(0), END_OF_IMAGE)),
  "med-3-stuffed-marker": badJpeg(
    jpegFile(frame(), bytes(0xff, 0x00), scan, bytes(0), END_OF_IMAGE),
  ),
  "med-3-short-length": badJpeg(
    jpegFile(segment(0xe0, bytes(), 1), frame(), scan, bytes(0), END_OF_IMAGE),
  ),
  "med-3-segment-overrun": badJpeg(
    Buffer.concat([START, frame(), segment(0xe0, bytes(0), 60_000)]),
  ),

  "med-4-not-mp3": badAudio(png()),
  "med-4-too-short": badAudio(mp3Frame.subarray(0, 23)),
  "med-4-no-sync": badAudio(frameWith(1, 0x7b)),
  "med-4-reserved-version": badAudio(frameWith(1, 0xeb)),
  "med-4-layer-two": badAudio(frameWith(1, 0xfd)),
  "med-4-free-bitrate": badAudio(frameWith(2, 0x00)),
  "med-4-bad-bitrate": badAudio(frameWith(2, 0xf0)),
  "med-4-reserved-rate": badAudio(frameWith(2, 0x9c)),
  "med-4-id3-version": badAudio(tagWith(3, 5)),
  "med-4-id3-revision": badAudio(tagWith(4, 0xff)),
  // Version 2.3 defines no flag 0x10.
  "med-4-id3-flags": badAudio(tagWith(5, 0x10)),
  "med-4-id3-size": badAudio(tagWith(6, 0x80)),
  "med-4-id3-overrun": badAudio(tagWith(7, 0x7f)),
  "med-4-id3-footer": badAudio(
    Buffer.concat([id3(4, 0x10).subarray(0, 26), Buffer.alloc(10), mp3Frame]),
  ),
  "med-4-two-tags": badAudio(Buffer.concat([id3(3), id3(3), mp3Frame])),

  "med-5-zero-width": badImage(png(0, 1)),
  "med-5-too-wide": badImage(png(8193, 1)),
  "med-5-too-many-pixels": badImage(png(5000, 5001)),
  "med-5-jpeg-zero-height": badJpeg(jpeg(1, 0)),

  "med-6-missing-asset": attached({ alt: "A black pixel." }),
  "med-6-alt-too-long": attached({ ...IMAGE, alt: "a".repeat(1001) }),
  "med-6-empty-transcript": attached({ ...AUDIO, transcript: "" }),
  "med-6-not-object": attached("assets/a.png"),
  "med-7-other-spelling": attached({ ...IMAGE, asset: "assets/./a.png" }),
  "med-7-other-case": attached({ ...IMAGE, asset: "assets/A.png" }),
  "med-8-twice": attached(IMAGE, IMAGE),
  "med-9-no-alt": attached({ asset: "assets/a.png" }),
  "med-9-transcript": attached({ ...IMAGE, transcript: "A black pixel." }),
  "med-10-no-transcript": attached({ asset: "assets/b.mp3" }),
  "med-10-alt": attached({ ...AUDIO, alt: "Silence." }),
  "txt-3-alt-control": attached({ ...IMAGE, alt: "A\u0007bell" }),
  "lang-1-attachment": attached({ ...IMAGE, language: "en_GB" }),
  "json-7-attachment": attached({ ...IMAGE, caption: "A black pixel." }),

  // The key names a path that no file can have, so the file it meant is absent.
  "man-7-outside-assets": {
    "manifest.json": json(manifest({ assets: { "images/a.png": "image/png" } })),
    "content.json": json(content()),
    "images/a.png": png(),
  },
  "man-7-type-not-string": {
    "manifest.json": json(manifest({ assets: { "assets/a.png": 1 } })),
    "content.json": json(content()),
    "assets/a.png": png(),
  },

  "json-1-invalid-utf8": {
    "manifest.json": Buffer.concat([
      Buffer.from('{"formatVersion":"0.1","id":"6f1c2a9e-4b7d-4c3a-8e15-9a2b0c4d5e6f","title":"'),
      bytes(0xc3, 0x28),
      Buffer.from('","language":"en"}\n'),
    ]),
    "content.json": json(content()),
  },
  // A surrogate encoded as bytes is not UTF-8, unlike an escaped one.
  "json-1-encoded-surrogate": {
    "manifest.json": json(manifest()),
    "content.json": Buffer.concat([
      Buffer.from('{"materials":[{"id":"m","body":{"text":"'),
      bytes(0xed, 0xa0, 0x80),
      Buffer.from('"}}],"activities":[]}\n'),
    ]),
  },
};
