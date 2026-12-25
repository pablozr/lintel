import type { AudioRetention } from '../../../../shared/contracts';
import type { MeetingsDeps } from '../ports';
import { deleteMeetingAudio } from './delete-meeting-audio';
import { listExpiredAudio } from './list-expired-audio';

/**
 * Apaga o áudio das reuniões que a pessoa confirmou. A lista é refeita aqui: o que ela não viu, ou que
 * deixou de estar vencido desde então, fica.
 */
export async function deleteExpiredAudio(deps: MeetingsDeps, projectId: string, confirmed: readonly string[]): Promise<AudioRetention> {
  const { expired } = await listExpiredAudio(deps, projectId);
  for (const { id } of expired) if (confirmed.includes(id)) await deleteMeetingAudio(deps, projectId, id);
  return listExpiredAudio(deps, projectId);
}
