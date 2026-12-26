import { createHash } from 'node:crypto';
import { stat } from 'node:fs/promises';
import type { ParakeetJob } from './parakeet-job';

/** Os modelos são fixados pelo instalador. Detecta também a troca local entre passadas. */
export async function modelRevision(job: ParakeetJob): Promise<string> {
  const files = await Promise.all([job.encoder, job.decoder, job.joiner, job.tokens].map(async (path) => {
    const file = await stat(path, { bigint: true });
    return [path, String(file.ino), String(file.size), String(file.mtimeNs), String(file.ctimeNs)];
  }));
  return JSON.stringify(files);
}

/** O hash usa o próprio PCM que vai ao modelo, sem reler o WAV e sem depender da data dele. */
export function windowDigest(job: ParakeetJob, pcm: Int16Array, models: string): string {
  const config = [job.wavPath, job.window, job.speech, job.threads, job.vocabulary, models];
  return createHash('sha256').update(JSON.stringify(config)).update(pcm).digest('hex');
}
