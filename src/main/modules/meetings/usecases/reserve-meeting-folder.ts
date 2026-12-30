import { join } from 'node:path';
import { meetingFolder } from '../domain/meeting';
import type { MeetingsDeps } from '../ports';

/**
 * Cria a pasta de uma reunião nova, que passa a ser só de quem chamou. Gravação e importações
 * passam por aqui: no mesmo minuto, cada uma fica com um nome.
 */
export async function reserveMeetingFolder(deps: MeetingsDeps, meetingsDir: string, start: Date): Promise<{ id: string; dir: string }> {
  const taken = await deps.files.folders(meetingsDir);
  for (;;) {
    const id = meetingFolder(start, taken);
    const dir = join(meetingsDir, id);
    if (await deps.files.createFolder(dir)) return { id, dir };
    taken.push(id);
  }
}
