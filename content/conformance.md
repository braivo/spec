---
title: Conformance
---

There are three conformance classes: packages, readers, and validators.

## Packages

A package conforms if it meets every requirement on packages in this specification.

**CNF-1** A producer MUST write only conforming packages.

A conforming package is also called *valid*. Requirements stated with SHOULD, and those on a producer's conduct ([MAN-10 and MAN-12](./manifest.md#license-and-attribution)), do not affect validity.

## Check order

**CNF-2** An implementation MUST check a package in these stages. It MUST NOT go on to the next stage after finding the package invalid or unsupported, and MUST NOT read the data of any file other than `manifest.json` before stage 4.

1. **Container**, without reading any file's data:
   - for an archive, LIM-6 and ZIP-2 to ZIP-14;
   - for both forms, PKG-4 to PKG-8 and LIM-1;
   - for a directory, PKG-10.
2. **Manifest document:** `manifest.json` exists (PKG-1); the bytes read from it are within LIM-2, whatever size an archive declares; for an archive, its data meets ZIP-15; and it meets JSON-1 to JSON-6.
3. **Version:** `formatVersion` is present and a string (MAN-1), and is [supported](./versioning.md).
4. **Everything else.** First the file set and the sizes: PKG-1 to PKG-3, and LIM-3 to LIM-5, which for an archive apply here to the declared sizes. An implementation MUST complete these checks before it reads any further data, and MUST NOT read any if a size exceeds its limit. Then every file's data. All remaining requirements belong to this stage too.

The requirements on how an implementation reads, such as PKG-11, PKG-13, and ZIP-16, apply in every stage.

Note: for a package of an unsupported version, a disallowed compression method on any entry makes the verdict invalid (stage 1), while a wrong CRC-32 on an entry other than the manifest leaves it unsupported.

## Validators

**CNF-3** A validator MUST reach exactly one verdict for a package:

- **valid**: the package conforms;
- **invalid**: the package violates a requirement; the validator MUST name, by its identifier, at least one requirement violated in the failing [stage](#check-order), and where there are several, any of them will do;
- **unsupported**: the validator cannot judge, because it does not support the format version, or because of its own [limits or resources](#limits-and-resources). The validator MUST say which of the two applies.

**CNF-4** A validator MUST NOT report **valid** unless it has checked every package requirement. It MUST NOT [recover](#unknown-activity-types) from any violation. It SHOULD report all the violations it can find within the failing stage.

**CNF-5** A validator MAY add warnings, for example about unmet recommendations; they MUST NOT change the verdict. It SHOULD say where in the package each violation or warning is, for example the path of an undeclared file.

## Readers

**CNF-6** A reader MUST end an import with exactly one outcome and make it, and the reason for a rejection, known to the user or caller:

- **complete**: every record was imported;
- **partial**: at least one record was imported and at least one skipped;
- **rejected**: nothing was imported, because the package is invalid or unsupported, or holds no record the reader can use.

**CNF-7** A reader MUST reject an invalid package, except for the recovery below. It MUST NOT keep any content of a rejected package.

**CNF-9** A reader that skips any record of a package it accepts, for example because it supports only materials or only some activity types, MUST report the outcome as partial and give the identifiers of the skipped records. If it would import none, the outcome is rejected.

How a reader displays or keeps the records it imports, including which of their optional members it uses, is up to the reader.

## Limits and resources

**CNF-8** A reader or validator MAY enforce limits lower than the format's, and may run out of resources. It MUST then report the package as unsupported by that implementation, not as invalid. If it has already established a violation in the current stage, the package is invalid.

## Unknown activity types

An activity of an [unknown type](./activities.md) violates [ACT-1](./activities.md), so its package is invalid. A reader may nevertheless salvage the rest.

**CNF-10** A reader MAY waive ACT-1, and no other requirement. It then imports the package without the activities of an unknown type, [skipping](#readers) each one.

Requirements on the members [common to all activities](./content-model.md#activities) therefore still apply to such an activity, including that it has a `prompt`. Its other members are not judged. All requirements on the rest of the package apply unchanged.
