import type { SavedVoiceInfo } from '../../../../shared/contracts';
import type { MeetingsDeps } from '../ports';
import { listVoices } from './list-voices';

/** Apaga uma impressão de voz (ADR-0015): a pessoa deixa de ser sugerida naquele canal. */
export function deleteVoice(deps: MeetingsDeps, voiceId: string): SavedVoiceInfo[] {
  deps.voices.deleteVoice(voiceId);
  return listVoices(deps);
}
