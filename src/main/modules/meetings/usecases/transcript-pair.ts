import { join } from 'node:path';
import { readTranscriptJson, transcriptFiles, transcriptJson, transcriptMarkdown, type Transcript } from '../domain/transcript';
import type { MeetingsDeps } from '../ports';

/**
 * O `transcricao.json` é a fonte, e o `transcricao.md` sai dele. São duas gravações: uma marca na pasta,
 * posta antes da primeira e tirada depois da segunda, diz à próxima abertura do app que faltou o `.md`.
 */

const queues = new Map<string, Promise<unknown>>();

/** Uma mudança por vez em cada reunião: duas juntas leriam o mesmo arquivo, e uma apagaria a outra. */
export function inLine<T>(dir: string, run: () => Promise<T>): Promise<T> {
  const done = (queues.get(dir) ?? Promise.resolve()).then(run, run);
  const tail = done.catch(() => undefined);
  queues.set(dir, tail);
  void tail.then(() => queues.get(dir) === tail && queues.delete(dir));
  return done;
}

/** A primeira metade. Depois dela, `saveMarkdown`. */
export async function saveJson(deps: MeetingsDeps, dir: string, transcript: Transcript): Promise<void> {
  const marker = join(dir, transcriptFiles.pending);
  const pending = await deps.files.exists(marker);
  await deps.files.writeText(marker, '');
  try {
    await deps.files.writeText(join(dir, transcriptFiles.json), transcriptJson(transcript));
  } catch (error) {
    // O `.json` não mudou. A marca de uma falha anterior continua valendo.
    if (!pending) await deps.files.removeFile(marker).catch(() => undefined);
    throw error;
  }
}

/** Devolve se o `.md` estava diferente. */
export async function saveMarkdown(deps: MeetingsDeps, dir: string, meetingId: string, transcript: Transcript): Promise<boolean> {
  const file = join(dir, transcriptFiles.markdown);
  const text = transcriptMarkdown(meetingId, transcript);
  const changed = (await deps.files.readText(file)) !== text;
  if (changed) await deps.files.writeText(file, text);
  // Os dois já combinam: uma marca que não sai só faz a próxima abertura conferir de novo.
  await deps.files.removeFile(join(dir, transcriptFiles.pending)).catch(() => undefined);
  return changed;
}

/** Ao abrir o app: refaz o `.md` da reunião que parou entre as duas gravações. O commit espera o próximo pedido da pessoa. */
export async function recoverMarkdown(deps: MeetingsDeps, dir: string, meetingId: string): Promise<void> {
  if (!(await deps.files.exists(join(dir, transcriptFiles.pending)))) return;
  // A fila de jobs já voltou a andar: a transcrição pode estar gravando os mesmos arquivos.
  await inLine(dir, async () => {
    const json = await deps.files.readText(join(dir, transcriptFiles.json));
    const transcript = json === null ? null : readTranscriptJson(json);
    if (transcript) await saveMarkdown(deps, dir, meetingId, transcript);
  });
}
