import { stat } from 'node:fs/promises';
import { join } from 'node:path';
import { meetingFiles } from '../domain/meeting';
import { transcriptFiles } from '../domain/transcript';

/** Data e tamanho da transcrição e da ficha, sem ler os arquivos. */
export async function fsMeetingSignature(meetingDir: string): Promise<string | null> {
  try {
    const stats = await Promise.all([transcriptFiles.json, meetingFiles.meta].map((name) => stat(join(meetingDir, name))));
    return stats.map((s) => `${s.mtimeMs}:${s.size}`).join(':');
  } catch {
    return null;
  }
}
