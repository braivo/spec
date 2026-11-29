---
title: Media
---

Media files are part of the package. A package never refers to remote media.

Assets are [declared in the manifest](./manifest.md#members) and used through attachments on records. An asset may be attached to several records, or to none.

**MED-13** A producer SHOULD warn when it exports a package with an asset that no record attaches, so that unintended files are noticed.

## Media types

**MED-1** An asset's declared media type and the end of its path MUST be one of these pairs.

| Media type | Path ends with | Content |
| --- | --- | --- |
| `image/png` | `.png` | [PNG](https://www.w3.org/TR/png-3/) |
| `image/jpeg` | `.jpg` | [JPEG](https://www.w3.org/Graphics/JPEG/itu-t81.pdf) |
| `audio/mpeg` | `.mp3` | MP3 (MPEG audio Layer III, [RFC 3003](https://www.rfc-editor.org/rfc/rfc3003.html)) |

## Content checks

These structural checks apply to every declared asset, attached or not. They reject files of the wrong type and files that are little more than a header. They do not establish that a file decodes. Byte offsets count from 0, and multi-byte integers are big-endian.

**MED-2** An asset declared as `image/png` MUST consist of the PNG signature (`89 50 4E 47 0D 0A 1A 0A`) followed by chunks, each a 4-byte length, a 4-byte type, that many bytes of data, and a 4-byte CRC, with:

- an `IHDR` chunk of length 13 first, whose data begins with the 4-byte width and the 4-byte height;
- at least one `IDAT` chunk with a length greater than 0;
- an `IEND` chunk of length 0 that ends the file, with no earlier `IEND`;
- no `acTL` chunk: animated PNG is not allowed.

CRC values are not checked.

**MED-3** An asset declared as `image/jpeg` MUST begin with the start of image marker (`FF D8`), followed by marker segments in which a frame header comes before the first start of scan, and that start of scan comes before any end of image marker (`FF D9`). After that start of scan segment there MUST be an `FF D9` byte pair, and the first such pair MUST begin at least one byte after the end of the segment. Reading from offset 2 up to the start of scan:

1. A marker is one or more `FF` bytes followed by a byte other than `00` and `FF`. Any other byte where a marker is expected fails the check.
2. Markers `01` and `D0` to `D8` have no segment. Every other marker except `D9` is followed by a 2-byte length, at least 2, counting itself and the rest of the segment.
3. The frame header is the first segment with a marker from `C0` to `CF`, excluding `C4`, `C8`, and `CC`. Its length is at least 7; after the length come one byte of precision, then the 2-byte height and the 2-byte width.
4. The start of scan is the marker `DA`.

A segment that extends past the end of the file fails the check.

**MED-4** An asset declared as `audio/mpeg` MUST contain, at offset 0 or immediately after one ID3v2 tag at offset 0, a 4-byte MPEG audio frame header followed by at least 20 more bytes. In the header the first 11 bits are set; the version bits are not `01`; the layer bits are `01` (Layer III); the bitrate index is neither `0000` nor `1111`; and the sampling rate index is not `11`.

A file that begins with `ID3` has a tag, whose 10-byte header MUST meet these conditions:

| Offset | Content |
| --- | --- |
| 3 | Major version: 2, 3, or 4 |
| 4 | Revision: not `FF` |
| 5 | Flags: no bit set outside `C0` for version 2, `E0` for version 3, `F0` for version 4 |
| 6–9 | Size: four bytes below `80`; the size is their low 7 bits, concatenated |

The tag is 10 bytes plus the size. In version 4 only, flag `10` adds a 10-byte footer, which MUST be `3DI` followed by a copy of header offsets 3 to 9.

**MED-5** An image's width and height MUST each be from 1 to 8,192 pixels, and their product MUST NOT exceed 25,000,000.

## Decoding

**MED-12** A reader that decodes an asset MUST bound the memory and time it uses. When decoding fails or would exceed a bound, that is a display failure, not a fault in the package: the reader MUST still keep the record and present the attachment's `alt` or `transcript` instead.

## Attachments

```json
{
  "attachments": [
    { "asset": "assets/apple.png", "alt": "A red apple with one green leaf." },
    { "asset": "assets/mela.mp3", "transcript": "la mela", "language": "it" }
  ]
}
```

**MED-6** `attachments` MUST be an array of objects, each with the following members.

| Member | Presence | Value |
| --- | --- | --- |
| `asset` | REQUIRED | The path of an asset |
| `alt` | See MED-9 | [Plain text](./text.md#strings) of 0 to 1,000 characters |
| `transcript` | See MED-10 | Plain text of 1 to 20,000 characters |
| `language` | OPTIONAL | A [language tag](./text.md#language) |

**MED-7** `asset` MUST be exactly a member name of the manifest's `assets` object.

**MED-8** The attachments of one record MUST refer to distinct assets.

**MED-9** An attachment of an image MUST have `alt` and MUST NOT have `transcript`. An empty `alt` declares the image decorative; an informative image needs a description.

**MED-10** An attachment of audio MUST have `transcript`, giving the speech or describing the sound, and MUST NOT have `alt`.

`language` is the language of the `alt` or `transcript` and of any language in the media itself. It defaults to the package's language.

**MED-11** A producer SHOULD make a text alternative carry the information a learner needs from the media without giving away an answer.

Note: attachments of an activity belong to its prompt, and a reader may show them before a response. Attach media that reveals the answer, such as a recording of it, to a cited material instead.
