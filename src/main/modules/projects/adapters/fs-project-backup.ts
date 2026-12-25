import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream, existsSync } from 'node:fs';
import { mkdir, readdir, readFile, rm, stat, statfs, writeFile } from 'node:fs/promises';
import { dirname, join, relative, sep } from 'node:path';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { totalBytes, type CopiedFile, type TreeCopy } from '../domain/backup';
import type { ProjectBackup } from '../ports';

/** Quantas vezes refazer o que mudou no meio da cópia antes de desistir. */
const MAX_ROUNDS = 5;

interface Listing {
  dirs: string[];
  files: Map<string, { bytes: number; mtimeMs: number }>;
  skipped: string[];
}

export class FsProjectBackup implements ProjectBackup {
  async copyTree(from: string, to: string): Promise<TreeCopy> {
    const copied = new Map<string, CopiedFile>();
    let done: Listing | null = null;
    let now = await list(from);
    await mkdir(to, { recursive: true });
    for (let round = 0; round < MAX_ROUNDS; round++) {
      for (const dir of now.dirs) await mkdir(join(to, dir), { recursive: true });
      for (const path of [...copied.keys()]) {
        if (now.files.has(path)) continue;
        await rm(join(to, path), { force: true });
        copied.delete(path);
      }
      for (const [path, info] of now.files) {
        const last = done?.files.get(path);
        if (copied.has(path) && last?.bytes === info.bytes && last.mtimeMs === info.mtimeMs) continue;
        copied.delete(path);
        const file = await copyFile(from, to, path);
        if (file) copied.set(path, file);
      }
      done = now;
      now = await list(from);
      if (sameFiles(done, now) && copied.size === now.files.size)
        return { dirs: now.dirs, files: [...copied.values()].sort((a, b) => (a.path < b.path ? -1 : 1)), skipped: now.skipped };
    }
    throw new Error('O projeto não parou de mudar durante a cópia. Espere o que está rodando terminar e tente de novo.');
  }

  async size(dir: string): Promise<number> {
    return totalBytes([...(await list(dir)).files.values()]);
  }

  async freeSpace(dir: string): Promise<number> {
    const { bavail, bsize } = await statfs(dir);
    return bavail * bsize;
  }

  async exists(path: string): Promise<boolean> {
    return existsSync(path);
  }

  async ensureDir(dir: string): Promise<void> {
    await mkdir(dir, { recursive: true });
  }

  async writeText(path: string, text: string): Promise<void> {
    await writeFile(path, text, 'utf8');
  }

  async readText(path: string): Promise<string | null> {
    try {
      return await readFile(path, 'utf8');
    } catch (error) {
      if (missing(error)) return null;
      throw error;
    }
  }

  async discard(dir: string): Promise<void> {
    await rm(dir, { recursive: true, force: true, maxRetries: 3 });
  }
}

async function list(root: string): Promise<Listing> {
  const listing: Listing = { dirs: [], files: new Map(), skipped: [] };
  for (const entry of await readdir(root, { recursive: true, withFileTypes: true })) {
    const path = relative(root, join(entry.parentPath, entry.name)).split(sep).join('/');
    if (entry.isDirectory()) listing.dirs.push(path);
    else if (entry.isFile()) {
      const info = await stat(join(root, path)).catch(ignoreMissing);
      if (info) listing.files.set(path, { bytes: info.size, mtimeMs: info.mtimeMs });
    } else listing.skipped.push(path);
  }
  return listing;
}

function sameFiles(a: Listing, b: Listing): boolean {
  if (a.files.size !== b.files.size || a.dirs.length !== b.dirs.length) return false;
  return [...a.files].every(([path, info]) => {
    const other = b.files.get(path);
    return other?.bytes === info.bytes && other.mtimeMs === info.mtimeMs;
  });
}

/** Copia um arquivo e o relê no destino. Devolve null se ele sumiu da origem no meio do caminho. */
async function copyFile(from: string, to: string, path: string): Promise<CopiedFile | null> {
  const target = join(to, path);
  const hash = createHash('sha256');
  let bytes = 0;
  await mkdir(dirname(target), { recursive: true });
  const meter = new Transform({
    transform(chunk: Buffer, _encoding, next) {
      hash.update(chunk);
      bytes += chunk.length;
      next(null, chunk);
    },
  });
  try {
    await pipeline(createReadStream(join(from, path)), meter, createWriteStream(target));
  } catch (error) {
    if (!missing(error) || existsSync(join(from, path))) throw error;
    await rm(target, { force: true });
    return null;
  }
  const sha256 = hash.digest('hex');
  if ((await hashFile(target)) !== sha256) throw new Error(`O arquivo copiado não bateu com o original: ${path}. O disco de destino pode estar com defeito.`);
  return { path, bytes, sha256 };
}

async function hashFile(path: string): Promise<string> {
  const hash = createHash('sha256');
  await pipeline(createReadStream(path), hash);
  return hash.digest('hex');
}

function missing(error: unknown): boolean {
  return (error as NodeJS.ErrnoException | null)?.code === 'ENOENT';
}

function ignoreMissing(error: unknown): null {
  if (missing(error)) return null;
  throw error;
}
