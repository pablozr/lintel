import { join } from 'node:path';
import { MAX_LINE_LENGTH } from '../../../../shared/replace-words';
import { correctionsFile, correctionsJson, readCorrections, type Correction } from '../domain/corrections';
import { assertMeetingId, commitMessage, MEETINGS_FOLDER } from '../domain/meeting';
import { readTranscriptJson, transcriptFiles, transcriptJson, transcriptMarkdown, type Transcript } from '../domain/transcript';
import type { MeetingsDeps } from '../ports';

/** O que a correção de uma fala e a troca em todas têm em comum: ler, validar e gravar (ADR-0034). */

const queues = new Map<string, Promise<unknown>>();

/** Uma correção por vez em cada reunião: duas juntas leriam o mesmo arquivo, e uma apagaria a outra. */
export function oneAtATime<T>(deps: MeetingsDeps, projectId: string, meetingId: string, run: () => Promise<T>): Promise<T> {
  const key = join(deps.projectDir(projectId), MEETINGS_FOLDER, meetingId);
  const done = (queues.get(key) ?? Promise.resolve()).then(run, run);
  const tail = done.catch(() => undefined);
  queues.set(key, tail);
  void tail.then(() => queues.get(key) === tail && queues.delete(key));
  return done;
}

export async function openCorrections(
  deps: MeetingsDeps,
  projectId: string,
  meetingId: string,
): Promise<{ transcript: Transcript; corrections: Correction[] }> {
  assertMeetingId(meetingId);
  const dir = join(deps.projectDir(projectId), MEETINGS_FOLDER, meetingId);
  const [json, saved] = await Promise.all([
    deps.files.readText(join(dir, transcriptFiles.json)),
    deps.files.readText(join(dir, correctionsFile)),
  ]);
  const transcript = json === null ? null : readTranscriptJson(json);
  if (!transcript) throw new Error('Esta reunião ainda não tem transcrição.');
  const corrections = readCorrections(saved);
  if (!corrections) throw new Error(`O arquivo ${correctionsFile} desta reunião está estragado. Conserte ou apague o arquivo antes de corrigir.`);
  return { transcript, corrections };
}

/** Por que um texto de fala não pode ser gravado, ou null se pode. */
export function lineProblem(text: string): 'vazia' | 'longa' | null {
  if (!text) return 'vazia';
  return text.length > MAX_LINE_LENGTH ? 'longa' : null;
}

export async function saveCorrections(
  deps: MeetingsDeps,
  projectId: string,
  meetingId: string,
  transcript: Transcript,
  corrections: readonly Correction[],
): Promise<void> {
  const projectDir = deps.projectDir(projectId);
  const dir = join(projectDir, MEETINGS_FOLDER, meetingId);
  // As correções primeiro: se cair no meio, o original não se perde.
  await deps.files.writeText(join(dir, correctionsFile), correctionsJson(corrections));
  await deps.files.writeText(join(dir, transcriptFiles.json), transcriptJson(transcript));
  await deps.files.writeText(join(dir, transcriptFiles.markdown), transcriptMarkdown(meetingId, transcript));
  await deps.git.commit(projectDir, [`${MEETINGS_FOLDER}/${meetingId}`], commitMessage.correct(meetingId)).catch(onlyCommitFailed);
}

/** Os arquivos já estão no disco: quem lê o erro precisa saber que não perdeu o que escreveu. */
export function onlyCommitFailed(error: unknown): never {
  const why = error instanceof Error ? error.message.trim() : String(error);
  throw new Error(
    `A mudança foi salva. Só falta registrá-la no histórico do projeto (git), e o Lintel tenta de novo no próximo registro. Motivo: ${why.replace(/\.$/, '')}.`,
    { cause: error },
  );
}

/** "Tentar de novo" com a mudança já no disco: refaz só o commit que falhou. Devolve false se não há nenhum. */
export function retryCommit(deps: MeetingsDeps, projectId: string, meetingId: string): Promise<boolean> {
  return deps.git.retry(deps.projectDir(projectId), [`${MEETINGS_FOLDER}/${meetingId}`]).catch(onlyCommitFailed);
}
