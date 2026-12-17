import type { RecordingPrefs } from '../../../../shared/contracts';
import type { MeetingsDeps } from '../ports';

/** Guarda o último modo, microfone e fone, para a próxima preparação vir preenchida (ADR-0019). */
export function saveRecordingPrefs(deps: MeetingsDeps, prefs: RecordingPrefs): RecordingPrefs {
  deps.prefs.set(prefs);
  return deps.prefs.get();
}
