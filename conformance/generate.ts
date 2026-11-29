/**
 * Writes the cases that cannot be written by hand: binary files, which are small
 * and committed in `generated/`, and cases that are huge or that Git or some file
 * systems cannot hold, which are written on demand.
 *
 *   bun conformance/generate.ts                      rewrite generated/
 *   bun conformance/generate.ts --on-demand [dir]    write on-demand/, or into dir
 */
import { mkdir, open, rm, symlink, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

import { archives } from "./cases/archives";
import { media } from "./cases/media";
import { onDemand } from "./cases/on-demand";

/** The files of a directory package, or the bytes of an archive. */
export type Case = Buffer | Record<string, Buffer | string>;

export async function writeFiles(root: string, files: Record<string, Buffer | string>) {
  for (const [path, data] of Object.entries(files)) {
    await mkdir(dirname(join(root, path)), { recursive: true });
    await writeFile(join(root, path), data);
  }
}

/** Writes the committed cases into `out`, replacing it. */
export async function generate(out: string): Promise<void> {
  await rm(out, { recursive: true, force: true });
  await mkdir(out, { recursive: true });
  for (const [name, built] of Object.entries({ ...media, ...archives })) {
    if (Buffer.isBuffer(built)) await writeFile(join(out, name), built);
    else await writeFiles(join(out, name), built);
  }
}

/** Writes the cases that are not committed into `out`, replacing it. */
export async function generateOnDemand(out: string): Promise<void> {
  await rm(out, { recursive: true, force: true });
  await mkdir(out, { recursive: true });
  for (const [name, build] of Object.entries(onDemand)) {
    const at = join(out, name);
    await build({
      files: (files) => writeFiles(at, files),
      archive: (data) => writeFile(at, data),
      directory: async (path) => void (await mkdir(join(at, path), { recursive: true })),
      link: (target, path) => symlink(target, join(at, path)),
      pipe: async (path) => {
        const made = Bun.spawnSync(["mkfifo", join(at, path)]);
        if (!made.success) throw new Error(`mkfifo failed: ${made.stderr.toString()}`);
      },
      sparse: async (path, parts) => {
        await mkdir(dirname(join(at, path)), { recursive: true });
        const handle = await open(join(at, path), "w");
        try {
          let position = 0;
          for (const part of parts) {
            // A number stands for that many zero bytes, which take no room on disk.
            if (typeof part === "number") position += part;
            else {
              await handle.write(part, 0, part.length, position);
              position += part.length;
            }
          }
          await handle.truncate(position);
        } finally {
          await handle.close();
        }
      },
    });
  }
}

if (import.meta.main) {
  const [flag, directory] = process.argv.slice(2);
  if (flag === undefined) await generate(join(import.meta.dir, "generated"));
  else if (flag === "--on-demand") {
    await generateOnDemand(directory ?? join(import.meta.dir, "on-demand"));
  } else throw new Error(`unknown argument ${flag}`);
}
