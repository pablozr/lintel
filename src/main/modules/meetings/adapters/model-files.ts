import { createHash, type Hash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, open, rename, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';

/** Um modelo baixado sob demanda para `%APPDATA%/Lintel/modelos`, conferido pelo tamanho e pelo sha256. */
export interface ModelFile {
  file: string;
  bytes: number;
  sha256: string;
  url: string;
}

/**
 * Baixa os modelos que faltam em `dir`. `onProgress` vai de 0 a 1 sobre o total que falta, uma
 * vez por ponto percentual, e só é chamado se houver download.
 */
export async function ensureModels(
  dir: string,
  files: readonly ModelFile[],
  onProgress: (fraction: number) => void,
  signal: AbortSignal,
): Promise<void> {
  const missing: ModelFile[] = [];
  for (const file of files) if ((await sizeOf(join(dir, file.file))) !== file.bytes) missing.push(file);
  if (missing.length === 0) return;
  await mkdir(dir, { recursive: true });
  const total = missing.reduce((sum, f) => sum + f.bytes, 0);
  let before = 0;
  let reported = -1;
  for (const file of missing) {
    await download(file, join(dir, file.file), signal, (bytes) => {
      // Uma gravação no banco a cada 1%, não a cada pedaço da rede.
      const percent = Math.floor(((before + bytes) / total) * 100);
      if (percent !== reported) onProgress(percent / 100);
      reported = percent;
    });
    before += file.bytes;
  }
}

async function sizeOf(path: string): Promise<number | null> {
  try {
    return (await stat(path)).size;
  } catch {
    return null;
  }
}

/**
 * Baixa para `<arquivo>.part`, continuando de onde parou se o servidor aceitar `Range`, e só
 * renomeia depois de conferir o tamanho e o sha256.
 */
async function download(file: ModelFile, path: string, signal: AbortSignal, onBytes: (bytes: number) => void): Promise<void> {
  const part = `${path}.part`;
  const hash = createHash('sha256');
  let have = (await sizeOf(part)) ?? 0;
  if (have > file.bytes) {
    await rm(part);
    have = 0;
  }
  if (have > 0) await hashFile(part, hash);

  const response = await fetch(file.url, { signal, headers: have > 0 ? { Range: `bytes=${have}-` } : {} });
  if (!response.ok || !response.body) throw new Error(`Não foi possível baixar ${file.file}: HTTP ${response.status}.`);
  const handle = await open(part, response.status === 206 ? 'a' : 'w');
  let bytes = response.status === 206 ? have : 0;
  const digest = response.status === 206 ? hash : createHash('sha256');
  try {
    const reader = response.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      await handle.write(value);
      digest.update(value);
      bytes += value.byteLength;
      onBytes(bytes);
    }
  } finally {
    await handle.close();
  }
  const sha256 = digest.digest('hex');
  if (bytes !== file.bytes || sha256 !== file.sha256) {
    await rm(part, { force: true });
    throw new Error(`O download de ${file.file} veio corrompido. Tente de novo.`);
  }
  await rename(part, path);
}

function hashFile(path: string, hash: Hash): Promise<void> {
  return new Promise((resolve, reject) => {
    createReadStream(path)
      .on('data', (chunk) => hash.update(chunk))
      .on('end', resolve)
      .on('error', reject);
  });
}
