import { commitMessage, toAudioDays } from '../domain/project';
import type { ProjectsDeps } from '../ports';
import { loadProject } from './open-project';

/** Muda por quantos dias o áudio das reuniões fica guardado (ADR-0032). Null é "nunca apagar" e não apaga nada aqui. */
export async function setAudioRetention(deps: ProjectsDeps, id: string, days: number | null): Promise<void> {
  const audioDays = toAudioDays(days);
  if (days !== null && !audioDays) throw new Error('O prazo do áudio precisa ser um número inteiro de dias, a partir de 1.');
  const { dir, audioDays: before, ...meta } = await loadProject(deps, id);
  if (before === audioDays) return;
  await deps.store.saveMeta(dir, { ...meta, ...(audioDays ? { audioDays } : {}) }, commitMessage.audioRetention(audioDays));
}
