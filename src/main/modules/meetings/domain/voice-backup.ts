import type { VoiceChannel } from '../../../../shared/contracts';

export const MIN_BACKUP_PASSWORD = 10;

/** Uma voz como vai na cópia. O id não vai: ele é só deste computador. */
export interface BackedUpVoice {
  name: string;
  channel: VoiceChannel;
  model: string;
  centroid: number[];
  meetings: number;
  updatedAt: string;
}

export function assertBackupPassword(password: string): void {
  if (password.length < MIN_BACKUP_PASSWORD) throw new Error(`A senha precisa de pelo menos ${MIN_BACKUP_PASSWORD} caracteres.`);
}

export function voicesText(voices: readonly BackedUpVoice[]): string {
  return JSON.stringify({
    voices: voices.map(({ name, channel, model, centroid, meetings, updatedAt }) => ({ name, channel, model, centroid, meetings, updatedAt })),
  });
}

export function parseVoices(text: string): BackedUpVoice[] {
  const { voices } = JSON.parse(text) as { voices?: unknown };
  if (!Array.isArray(voices) || !voices.every(isVoice)) throw new Error('A cópia das vozes está estragada.');
  return voices;
}

function isVoice(value: unknown): value is BackedUpVoice {
  const { name, channel, model, centroid, meetings, updatedAt } = (value ?? {}) as Record<string, unknown>;
  return (
    typeof name === 'string' &&
    name.trim() !== '' &&
    (channel === 'microfone' || channel === 'sistema') &&
    typeof model === 'string' &&
    Array.isArray(centroid) &&
    centroid.length > 0 &&
    centroid.every((n) => typeof n === 'number' && Number.isFinite(n)) &&
    typeof meetings === 'number' &&
    typeof updatedAt === 'string'
  );
}
