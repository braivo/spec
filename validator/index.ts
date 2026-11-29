import { stat } from "node:fs/promises";

import { openArchive } from "./archive";
import { checkContent } from "./content";
import { openDirectory } from "./directory";
import { parseDocument } from "./json";
import { LIMITS } from "./limits";
import { checkManifest, type Assets } from "./manifest";
import { checkMedia } from "./media";
import { Findings, type Report } from "./report";
import { displayPath, type Source, type SourceFile } from "./source";
import { judge, UnsupportedVersion } from "./verdict";
import { Document, member } from "./values";

export type { Diagnostic, Report } from "./report";

const VERSION = "0.1";
const MANIFEST = "manifest.json";
const CONTENT = "content.json";

/**
 * Judges the package at `path`: a directory, or an archive file. The package is
 * treated as hostile: it is read within the format's limits, no link inside it
 * is followed, and nothing is written.
 *
 * Rejects only if `path` cannot be examined or is neither a directory nor a
 * file; every other outcome is a report.
 */
export async function validate(path: string): Promise<Report> {
  const target = await stat(path);
  if (!target.isDirectory() && !target.isFile()) {
    throw new Error(`${path} is neither a directory nor a file`);
  }

  const findings = new Findings();
  if (target.isFile() && !path.endsWith(".braivo")) {
    findings.warn("ZIP-1", "the name of an archive file should end in .braivo");
  }

  return judge(findings, async () => {
    const open = target.isDirectory() ? openDirectory : openArchive;
    const source = await open(path, findings);
    try {
      await check(source, findings);
    } catch (error) {
      await source.close().catch(() => {});
      throw error;
    }
    await source.close();
  });
}

/** The stages of CNF-2, the first of which opening the source has run. */
async function check(source: Source, findings: Findings): Promise<void> {
  if (findings.failed) return;

  // Stage 2: the manifest document.
  const manifestFile = source.files.get(MANIFEST);
  if (!manifestFile) return findings.fail("PKG-1", "the file is missing", MANIFEST);
  const bytes = await load(manifestFile, MANIFEST, LIMITS.manifest, "LIM-2", findings);
  if (!bytes) return;
  const manifest = parseDocument(bytes, MANIFEST, findings);
  if (!manifest || findings.failed) return;

  // Stage 3: the version.
  const version = member(manifest, "formatVersion");
  if (typeof version !== "string") {
    return findings.fail("MAN-1", "formatVersion must be a string", MANIFEST, "/formatVersion");
  }
  if (version !== VERSION) {
    throw new UnsupportedVersion(version);
  }

  // Stage 4: everything else. The file set and the sizes come first, and an
  // excessive size ends the check before any further data is read.
  const sized = checkSizes(source, manifest, findings);
  const assets = checkManifest(manifest, new Document(MANIFEST, findings));
  checkFileSet(source, assets, findings);
  if (!sized) return;

  const read = new Set([MANIFEST]);
  let attached: ReadonlySet<string> = new Set();
  const contentFile = source.files.get(CONTENT);
  if (contentFile) {
    read.add(CONTENT);
    const data = await load(contentFile, CONTENT, LIMITS.content, "LIM-3", findings);
    const content = data && parseDocument(data, CONTENT, findings);
    if (content) attached = checkContent(content, new Document(CONTENT, findings), assets);
  }

  for (const [asset, type] of assets) {
    // A declared path outside ASCII names no file: file paths are bytes.
    const file = source.files.get(asset);
    if (!file || read.has(asset)) continue;
    read.add(asset);
    const data = await load(file, asset, LIMITS.asset, "LIM-4", findings);
    if (data && type) {
      for (const fault of checkMedia(type, data)) findings.fail(fault.id, fault.message, asset);
    }
  }

  // ZIP-15 covers the data of every entry, declared or not.
  for (const [path, file] of source.files) {
    if (read.has(path)) continue;
    const fault = await file.read(LIMITS.total, () => {});
    if (fault) report(fault, displayPath(path), "LIM-5", findings);
  }

  for (const asset of assets.keys()) {
    // MED-13 asks this of producers; a validator may say so too (CNF-5).
    if (!findings.failed && !attached.has(asset)) {
      findings.warn("MED-13", "no record attaches the asset", asset);
    }
  }
}

/** LIM-3 to LIM-5 by declared sizes. Whether every size is within its limit. */
function checkSizes(source: Source, manifest: object, findings: Findings): boolean {
  let within = true;
  const exceeded = (id: string, message: string, path?: string) => {
    within = false;
    findings.fail(id, message, path);
  };
  const declared = member(manifest as Record<string, unknown>, "assets");
  let total = 0;
  for (const [path, { size }] of source.files) {
    total += size;
    if (path === CONTENT && size > LIMITS.content) {
      exceeded("LIM-3", `the file exceeds ${LIMITS.content} bytes`, path);
    }
    const asset =
      path !== MANIFEST &&
      path !== CONTENT &&
      typeof declared === "object" &&
      declared !== null &&
      Object.hasOwn(declared, path);
    if (asset && size > LIMITS.asset) {
      exceeded("LIM-4", `the asset exceeds ${LIMITS.asset} bytes`, displayPath(path));
    }
  }
  if (total > LIMITS.total) exceeded("LIM-5", `the files exceed ${LIMITS.total} bytes`);
  return within;
}

/** PKG-1 to PKG-3. */
function checkFileSet(source: Source, assets: Assets, findings: Findings): void {
  if (!source.files.has(CONTENT)) findings.fail("PKG-1", "the file is missing", CONTENT);
  for (const asset of assets.keys()) {
    if (!source.files.has(asset)) {
      findings.fail("PKG-2", "the declared asset does not exist as a file", asset);
    }
  }
  for (const path of source.files.keys()) {
    if (path !== MANIFEST && path !== CONTENT && !assets.has(path)) {
      findings.fail(
        "PKG-3",
        "the file is neither a document nor a declared asset",
        displayPath(path),
      );
    }
  }
}

/** The whole of a file, or nothing after reporting why it cannot be had. */
async function load(
  file: SourceFile,
  path: string,
  limit: number,
  id: string,
  findings: Findings,
): Promise<Buffer | undefined> {
  const chunks: Buffer[] = [];
  // The source reuses its buffer.
  const fault = await file.read(limit, (chunk) => chunks.push(Buffer.from(chunk)));
  if (fault) return void report(fault, path, id, findings);
  return Buffer.concat(chunks);
}

function report(
  fault: NonNullable<Awaited<ReturnType<SourceFile["read"]>>>,
  path: string,
  limit: string,
  findings: Findings,
): void {
  if (fault.kind === "data") findings.fail(fault.id, fault.message, path);
  else findings.fail(limit, "the file exceeds its size limit", path);
}
