import { createHash, type Hash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, open, rename, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';

/** Um modelo baixado sob demanda para `%APPDATA%/Lintel/modelos`, conferido pelo tamanho e pelo sha256. */
export interface ModelFile {
  file: string;
  bytes: number;
  sha256: string;
  /**
   * No Hugging Face, com o commit na URL, nunca `main`: o autor pode trocar o arquivo, e aí o hash deixa
   * de bater em toda instalação nova. Aconteceu com o Parakeet em 24/12/2026.
   */
  url: string;
}

/** Quantos bytes faltam em `dir`. O pedaço de um download interrompido ainda conta como falta. */
export async function missingBytes(dir: string, files: readonly ModelFile[]): Promise<number> {
  return (await missingFiles(dir, files)).reduce((sum, f) => sum + f.bytes, 0);
}

async function missingFiles(dir: string, files: readonly ModelFile[]): Promise<ModelFile[]> {
  const sizes = await Promise.all(files.map((f) => sizeOf(join(dir, f.file))));
  return files.filter((f, i) => sizes[i] !== f.bytes);
}

/** O download em curso em cada pasta. */
const queues = new Map<string, Promise<void>>();

/**
 * Baixa os modelos que faltam em `dir`. `onProgress` vai de 0 a 1 sobre o total que falta, uma
 * vez por ponto percentual, e só é chamado se houver download. Um por vez em cada pasta: o download
 * adiantado e a transcrição podem pedir o mesmo arquivo, e os dois escreveriam no mesmo `.part`.
 */
export async function ensureModels(
  dir: string,
  files: readonly ModelFile[],
  onProgress: (fraction: number) => void,
  signal: AbortSignal,
): Promise<void> {
  if ((await missingFiles(dir, files)).length === 0) return;
  const previous = queues.get(dir) ?? Promise.resolve();
  const turn = previous.then(() => {
    signal.throwIfAborted();
    return downloadMissing(dir, files, onProgress, signal);
  });
  const settled = turn.catch(() => undefined);
  queues.set(dir, settled);
  void settled.then(() => queues.get(dir) === settled && queues.delete(dir));
  // Na fila, um cancelamento não espera o download dos outros.
  await Promise.race([previous, aborted(signal)]);
  await turn;
}

function aborted(signal: AbortSignal): Promise<never> {
  return new Promise((_, reject) => {
    if (signal.aborted) reject(signal.reason as Error);
    signal.addEventListener('abort', () => reject(signal.reason as Error), { once: true });
  });
}

async function downloadMissing(
  dir: string,
  files: readonly ModelFile[],
  onProgress: (fraction: number) => void,
  signal: AbortSignal,
): Promise<void> {
  // De novo: quem estava na frente pode ter baixado os mesmos.
  const missing = await missingFiles(dir, files);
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
    }).catch((error: unknown) => {
      // O fetch diz só "fetch failed" ou "terminated" quando a rede cai.
      if (error instanceof TypeError && !signal.aborted)
        throw new Error(`A conexão caiu ao baixar ${file.file}. Confira a internet e tente de novo: o download continua de onde parou.`, { cause: error });
      throw error;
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
  signal.throwIfAborted();
  if (have === file.bytes) {
    // A queda pode ter ocorrido entre o último byte e a troca de nome.
    if (hash.digest('hex') === file.sha256) {
      await rename(part, path);
      onBytes(have);
      return;
    }
    await rm(part);
    have = 0;
  }

  const response = await fetch(file.url, { signal, headers: have > 0 ? { Range: `bytes=${have}-` } : {} });
  if (!response.ok || !response.body) throw new Error(`Não foi possível baixar ${file.file}: HTTP ${response.status}.`);
  const handle = await open(part, response.status === 206 ? 'a' : 'w');
  let bytes = response.status === 206 ? have : 0;
  const digest = response.status === 206 && have > 0 ? hash : createHash('sha256');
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
