import type { RestoredVoices } from '../../../../shared/contracts';
import { nameKey } from '../domain/speakers';
import { parseVoices } from '../domain/voice-backup';
import type { MeetingsDeps } from '../ports';
import { listVoices } from './list-voices';

/**
 * Traz as vozes de uma cópia cifrada. Se a pessoa já tem voz salva no mesmo canal, fica a mais
 * nova. Devolve null se quem pediu desistiu no seletor.
 */
export async function restoreVoices(deps: MeetingsDeps, password: string): Promise<RestoredVoices | null> {
  const path = await deps.voiceFile.chooseSource();
  if (!path) return null;
  const backedUp = parseVoices(await deps.voiceVault.open(await deps.voiceFile.read(path), password));
  const current = deps.voices.voices();
  let restored = 0;
  for (const voice of backedUp) {
    const here = current.find((v) => v.channel === voice.channel && nameKey(v.name) === nameKey(voice.name));
    if (here && here.updatedAt >= voice.updatedAt) continue;
    deps.voices.saveVoice(voice);
    restored++;
  }
  return { restored, kept: backedUp.length - restored, voices: listVoices(deps) };
}
