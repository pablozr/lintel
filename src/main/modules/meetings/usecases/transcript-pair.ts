import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { readTranscriptJson, transcriptFiles, transcriptJson, transcriptMarkdown, type Transcript } from '../domain/transcript';
import type { MeetingsDeps } from '../ports';

/**
 * O `transcricao.json` é a fonte, e o `transcricao.md` sai dele. São duas gravações: uma marca na pasta,
 * posta antes da primeira e tirada depois da segunda, diz à próxima abertura do app que faltou o `.md`.
 * Ela guarda qual `.md` aquele `.json` ia substituir: outro texto ali é edição da pessoa, e fica.
 */

/** O hash do `.json` novo e o do `.md` que ele substitui: `null` se não havia, ausente se não deu para ler. */
interface Pending {
  json: string;
  md?: string | null;
}

const hash = (text: string) => createHash('sha256').update(text).digest('hex');

/** `null` se a marca está vazia ou estragada. */
function readPending(text: string): Pending[] | null {
  try {
    const list = JSON.parse(text) as unknown;
    return Array.isArray(list) && list.every((p) => typeof (p as Pending | null)?.json === 'string') ? (list as Pending[]) : null;
  } catch {
    return null;
  }
}

const queues = new Map<string, Promise<unknown>>();

/** Uma mudança por vez em cada reunião: duas juntas leriam o mesmo arquivo, e uma apagaria a outra. */
export function inLine<T>(dir: string, run: () => Promise<T>): Promise<T> {
  const done = (queues.get(dir) ?? Promise.resolve()).then(run, run);
  const tail = done.catch(() => undefined);
  queues.set(dir, tail);
  void tail.then(() => queues.get(dir) === tail && queues.delete(dir));
  return done;
}

/** A primeira metade. Depois dela, `saveMarkdown`, ou a função devolvida, que desfaz o `.json` sem tocar no `.md`. */
export async function saveJson(deps: MeetingsDeps, dir: string, transcript: Transcript): Promise<() => Promise<void>> {
  const file = join(dir, transcriptFiles.json);
  const marker = join(dir, transcriptFiles.pending);
  const next = transcriptJson(transcript);
  const [json, mark, md] = await Promise.all([
    deps.files.readText(file),
    deps.files.readText(marker),
    deps.files.readText(join(dir, transcriptFiles.markdown)).catch(() => undefined),
  ]);
  if (json === next) return async () => undefined;

  const restoreMark = () => (mark === null ? deps.files.removeFile(marker) : deps.files.writeText(marker, mark)).catch(() => undefined);
  // Se cair antes do `.json` novo, o que já faltava do atual continua valendo.
  const before = (mark === null ? null : readPending(mark))?.filter((p) => json !== null && p.json === hash(json)) ?? [];
  const pending: Pending[] = [...before, { json: hash(next), md: md == null ? md : hash(md) }];
  await deps.files.writeText(marker, JSON.stringify(pending));
  try {
    await deps.files.writeText(file, next);
  } catch (error) {
    await restoreMark();
    throw error;
  }
  return async () => {
    await (json === null ? deps.files.removeFile(file) : deps.files.writeText(file, json));
    await restoreMark();
  };
}

/** Devolve se o `.md` estava diferente. */
export async function saveMarkdown(deps: MeetingsDeps, dir: string, meetingId: string, transcript: Transcript): Promise<boolean> {
  const file = join(dir, transcriptFiles.markdown);
  const text = transcriptMarkdown(meetingId, transcript);
  const changed = (await deps.files.readText(file)) !== text;
  if (changed) await deps.files.writeText(file, text);
  await dropMark(deps, dir);
  return changed;
}

/** Uma marca que não sai só faz a próxima abertura conferir de novo. */
function dropMark(deps: MeetingsDeps, dir: string): Promise<void> {
  return deps.files.removeFile(join(dir, transcriptFiles.pending)).catch(() => undefined);
}

/** Ao abrir o app: refaz o `.md` da reunião que parou entre as duas gravações. O commit espera o próximo pedido da pessoa. */
export async function recoverMarkdown(deps: MeetingsDeps, dir: string, meetingId: string): Promise<void> {
  if (!(await deps.files.exists(join(dir, transcriptFiles.pending)))) return;
  // A fila de jobs já voltou a andar: a transcrição pode estar gravando os mesmos arquivos.
  await inLine(dir, async () => {
    const [mark, json, md] = await Promise.all(
      [transcriptFiles.pending, transcriptFiles.json, transcriptFiles.markdown].map((name) => deps.files.readText(join(dir, name))),
    );
    const transcript = json ? readTranscriptJson(json) : null;
    if (mark == null || !json || !transcript) return;
    if (md != null && md !== transcriptMarkdown(meetingId, transcript)) {
      const pending = readPending(mark);
      const entry = pending?.find((p) => p.json === hash(json));
      // O `.json` que a marca anunciava não chegou: nada mudou, e não falta nada.
      if (pending && !entry) return dropMark(deps, dir);
      if (entry?.md !== hash(md)) {
        deps.notify(
          'Transcrição alterada fora do Lintel',
          `O ${transcriptFiles.markdown} de ${meetingId} ficou como está e pode não ter a última mudança feita no app. Salvar um nome ou uma correção na reunião refaz o arquivo sem a sua alteração.`,
        );
        return dropMark(deps, dir);
      }
    }
    await saveMarkdown(deps, dir, meetingId, transcript);
  });
}
