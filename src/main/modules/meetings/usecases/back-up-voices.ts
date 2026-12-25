import { assertBackupPassword, voicesText } from '../domain/voice-backup';
import type { MeetingsDeps } from '../ports';

/** Salva as vozes num arquivo cifrado, só quando a pessoa pede (ADR-0031). Devolve o caminho, ou null se ela desistiu. */
export async function backUpVoices(deps: MeetingsDeps, password: string): Promise<string | null> {
  assertBackupPassword(password);
  const voices = deps.voices.voices();
  if (!voices.length) throw new Error('Não há voz salva para copiar.');
  const path = await deps.voiceFile.chooseTarget(`vozes ${deps.clock.now().toISOString().slice(0, 10)}.lintelvozes`);
  if (!path) return null;
  await deps.voiceFile.write(path, await deps.voiceVault.seal(voicesText(voices), password));
  return path;
}
