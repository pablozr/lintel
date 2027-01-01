import { join } from 'node:path';
import { MAX_LINE_LENGTH } from '../../../../shared/replace-words';
import { savedWithoutCommit } from '../../../platform/errors';
import { correctionsFile, correctionsJson, readCorrections, settleCorrections, type Correction } from '../domain/corrections';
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
  return { transcript, corrections: settleCorrections(corrections, transcript.segments) };
}

/** A transcrição foi feita de novo, ou corrigida, com a tela aberta: a fala deste número já é outra. */
export const CHANGED = 'A transcrição mudou. Abra a reunião de novo para corrigir.';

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
  before: readonly Correction[],
  corrections: readonly Correction[],
): Promise<void> {
  const dir = join(deps.projectDir(projectId), MEETINGS_FOLDER, meetingId);
  // As correções antes, ainda com as desfeitas: se cair no meio, nenhum original se perde.
  const undone = before.filter((b) => !corrections.some((c) => c.track === b.track && c.startMs === b.startMs && c.endMs === b.endMs));
  await writeIfChanged(deps, join(dir, correctionsFile), correctionsJson([...corrections, ...undone]));
  await deps.files.writeText(join(dir, transcriptFiles.json), transcriptJson(transcript));
  await writeDerived(deps, dir, meetingId, transcript, corrections);
  await commitCorrections(deps, projectId, meetingId);
}

/**
 * O pedido que já está no `transcricao.json`: termina o que a tentativa anterior não gravou nem
 * registrou. `sameScreen`: a tela ainda mostra a fala de antes. Se aí não faltava nada, o pedido é velho.
 */
export async function finishCorrections(
  deps: MeetingsDeps,
  projectId: string,
  meetingId: string,
  transcript: Transcript,
  corrections: readonly Correction[],
  sameScreen: boolean,
): Promise<void> {
  const projectDir = deps.projectDir(projectId);
  const wrote = await writeDerived(deps, join(projectDir, MEETINGS_FOLDER, meetingId), meetingId, transcript, corrections);
  if (await deps.git.retry(projectDir, [`${MEETINGS_FOLDER}/${meetingId}`]).catch(onlyCommitFailed)) return;
  if (sameScreen && !wrote) throw new Error(CHANGED);
  // Sem mudança na pasta, não cria nada.
  await commitCorrections(deps, projectId, meetingId);
}

/** O que sai do `transcricao.json`. Devolve se algum arquivo estava diferente. */
async function writeDerived(deps: MeetingsDeps, dir: string, meetingId: string, transcript: Transcript, corrections: readonly Correction[]): Promise<boolean> {
  const fixed = await writeIfChanged(deps, join(dir, correctionsFile), correctionsJson(corrections));
  return (await writeIfChanged(deps, join(dir, transcriptFiles.markdown), transcriptMarkdown(meetingId, transcript))) || fixed;
}

async function writeIfChanged(deps: MeetingsDeps, file: string, text: string): Promise<boolean> {
  // Sem o arquivo de correções, não há nenhuma: um vazio não precisa nascer.
  if (((await deps.files.readText(file)) ?? correctionsJson([])) === text) return false;
  await deps.files.writeText(file, text);
  return true;
}

function commitCorrections(deps: MeetingsDeps, projectId: string, meetingId: string): Promise<void> {
  return deps.git.commit(deps.projectDir(projectId), [`${MEETINGS_FOLDER}/${meetingId}`], commitMessage.correct(meetingId)).catch(onlyCommitFailed);
}

/** Os arquivos já estão no disco: quem lê o erro precisa saber que não perdeu o que escreveu. */
export function onlyCommitFailed(error: unknown): never {
  throw savedWithoutCommit(error, 'Para registrar, repita o pedido ou salve algo de novo nesta reunião.');
}
