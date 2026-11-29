---
title: ZIP profile
---

An archive is a ZIP file, as defined by [PKWARE APPNOTE 6.3.10](https://pkware.cachefly.net/webdocs/casestudies/APPNOTE.TXT), that holds a [package](./package.md) with the package root at the root of the archive. The profile is deliberately narrow, so that every implementation sees the same files. Field names below are those of the APPNOTE.

**ZIP-1** The name of an archive file SHOULD end in `.braivo`. An implementation MUST NOT judge a package's validity by that name.

## Structure

**ZIP-2** An archive MUST be a single volume: every disk number field is 0.

**ZIP-3** The last 22 bytes of the file MUST be the end of central directory record, with a `.ZIP file comment length` of 0.

**ZIP-4** The file MUST consist of the following, in order, with no other bytes before, between, or after them:

1. one local record per entry, starting at offset 0, each made of a local file header, the file data, and a data descriptor if ZIP-10 calls for one;
2. the central directory, with one file header per local record, each giving the offset of its own record, in any order;
3. the end of central directory record, whose two entry counts, size, and offset describe that central directory.

**ZIP-5** An archive MUST NOT use ZIP64: no ZIP64 end of central directory record or locator, no extra field with ID `0x0001`, and no size, offset, or count field with all bits set.

## Entries

**ZIP-6** The compression method MUST be 0 (Stored) or 8 (Deflate). A Stored entry MUST declare equal compressed and uncompressed sizes.

**ZIP-7** General purpose bit flags other than bits 1, 2, 3, and 11 MUST NOT be set. This excludes every form of ZIP encryption.

**ZIP-8** `version needed to extract` MUST be the same in the local file header and the central directory header of an entry. It MUST be 20 for a Deflate entry, and from 10 to 20 for a Stored file or a directory entry.

Note: the APPNOTE gives 20 as the minimum for a directory, but widely used tools write 10.

**ZIP-9** The local file header and the central directory header of an entry MUST agree on the file name, compression method, and general purpose bit flags, and, when bit 3 is clear, on the CRC-32, compressed size, and uncompressed size.

**ZIP-10** When bit 3 is set, the CRC-32 and both sizes in the local file header MUST be 0, and a data descriptor MUST immediately follow the compressed data. It is 12 bytes (CRC-32, compressed size, uncompressed size), or 16 bytes beginning with the signature `0x08074b50`. Its values MUST equal those in the central directory header. When bit 3 is clear, there is no data descriptor.

The descriptor's length is the distance from the end of the compressed data to the next local record, or to the central directory.

**ZIP-11** Each extra field MUST be a sequence of complete blocks, each with a 2-byte ID, a 2-byte size, and that many bytes of data. The Info-ZIP Unicode Path block, ID `0x7075`, MUST NOT appear.

An entry whose name ends in `/` is a *directory entry*, and its path is the name without that `/`. Any other entry is a file, and its path is the whole name. The [path rules](./package.md#paths) apply to both.

Directory entries are optional: [PKG-8](./package.md#paths) derives directories from paths. An entry for a directory that holds no file violates PKG-4.

**ZIP-13** A directory entry MUST use method 0 and have a CRC-32 and sizes of 0.

**ZIP-14** Bits 12 to 15 of the upper 16 bits of `external file attributes` (the Unix file type) MUST be 0 or the type that matches the entry: `0x8` for a file, `0x4` for a directory. This applies whatever `version made by` says.

**ZIP-15** An entry's data MUST decompress without error. A Deflate stream MUST end exactly at the end of the compressed data, and the length and CRC-32 of the uncompressed data MUST equal the declared values.

Implementations ignore timestamps, `version made by`, file comments, other attribute bits, and other extra field blocks.

## Reading safely

**ZIP-16** An implementation MUST stop decompressing an entry as soon as its output exceeds the declared uncompressed size. The [check order](./conformance.md#check-order) says when declared sizes are compared with the limits.

Note: reading entries on demand avoids writing the archive to disk. An implementation that does extract an archive should do so only after all names have passed the path rules, into a new, empty directory.
