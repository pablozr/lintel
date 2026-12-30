import { join } from 'node:path';
import { MEETINGS_FOLDER } from '../domain/meeting';
import { readTranscriptJson, speakerLabel, transcriptFiles } from '../domain/transcript';
import type { MeetingLines, SearchDeps, SearchIndex } from '../ports/search';

const queue = new WeakMap<SearchIndex, Promise<void>>();

/**
 * Deixa o índice igual às pastas: lê só as reuniões com arquivo mudado e tira as que sumiram.
 * Uma sincronização de cada vez, e quem chega depois espera outra inteira.
 */
export function syncSearchIndex(deps: SearchDeps): Promise<void> {
  const next = (queue.get(deps.index) ?? Promise.resolve())
    .catch(() => undefined)
    .then(() => sync(deps))
    .finally(() => deps.index.flush());
  queue.set(deps.index, next);
  return next;
}

async function sync(deps: SearchDeps): Promise<void> {
  const key = (projectId: string, meetingId: string) => JSON.stringify([projectId, meetingId]);
  const stale = new Map(deps.index.meetings().map((m) => [key(m.projectId, m.meetingId), m]));
  for (const project of deps.projects()) {
    const meetingsDir = join(project.dir, MEETINGS_FOLDER);
    const folders = await deps.files.folders(meetingsDir).catch(() => []);
    const found = await Promise.all(
      folders.map(async (meetingId) => ({ meetingId, signature: await deps.signature(join(meetingsDir, meetingId)) })),
    );
    for (const { meetingId, signature } of found) {
      if (signature === null) continue;
      const indexed = stale.get(key(project.id, meetingId));
      if (indexed?.signature === signature) {
        stale.delete(key(project.id, meetingId));
        continue;
      }
      // Um arquivo preso por outro programa fica de fora agora e é lido na próxima.
      const content = await readLines(deps, join(meetingsDir, meetingId), meetingId).catch(() => null);
      if (!content) continue;
      stale.delete(key(project.id, meetingId));
      deps.index.replace({ projectId: project.id, meetingId, signature }, content);
    }
  }
  for (const meeting of stale.values()) deps.index.remove(meeting);
}

/** As falas como a tela mostra. Ficha ou transcrição estragada: nenhuma, até o arquivo mudar. */
async function readLines(deps: SearchDeps, dir: string, meetingId: string): Promise<MeetingLines> {
  const meta = await deps.files.readMeta(dir);
  const json = await deps.files.readText(join(dir, transcriptFiles.json));
  const transcript = json === null ? null : readTranscriptJson(json);
  const started = new Date(meta?.startedAt ?? '');
  if (!meta || meta.id !== meetingId || !transcript || Number.isNaN(started.getTime())) return { startedAt: '', lines: [] };
  const ids = [...new Set(transcript.segments.map((s) => s.speaker))];
  return {
    startedAt: started.toISOString(),
    lines: transcript.segments.map((s) => ({
      speaker: speakerLabel(s.speaker, ids, transcript.names),
      startMs: s.startMs,
      text: s.text.trim(),
    })),
  };
}
