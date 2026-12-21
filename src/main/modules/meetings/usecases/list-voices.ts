import type { SavedVoiceInfo } from '../../../../shared/contracts';
import type { MeetingsDeps } from '../ports';

/** As vozes salvas para as configurações, por nome. O centroide não sai do main; o modelo vira `outdated`. */
export function listVoices(deps: MeetingsDeps): SavedVoiceInfo[] {
  return deps.voices
    .voices()
    .map(({ id, name, channel, model, meetings, updatedAt }) => ({ id, name, channel, meetings, updatedAt, outdated: model !== deps.diarizer.model }))
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR') || a.channel.localeCompare(b.channel));
}
