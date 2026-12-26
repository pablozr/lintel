import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { GitRepo } from '../platform/git';

export const SECONDS = 90;

export const line = (start: number, text: string, end = start + 4000) => ({ inicioMs: start, fimMs: end, falante: 'sistema:0', trilha: 'sistema', texto: text, palavras: [] });

export const meeting = (id: string, lines: ReturnType<typeof line>[]): Record<string, string> => ({
  [`reunioes/${id}/meta.yaml`]: `id: ${id}
mode: online
headphones: true
micLabel: Microfone
startedAt: ${id.slice(0, 10)}T${id.slice(11, 13)}:00:00
endedAt: ${id.slice(0, 10)}T${id.slice(11, 13)}:01:30
durationSec: ${SECONDS}
interrupted: false
`,
  [`reunioes/${id}/transcricao.json`]: JSON.stringify({ versao: 2, modelo: 'smoke', falantes: { 'sistema:0': 'Helena' }, segmentos: lines }),
});

export async function approvePrevious(
  js: <T>(code: string) => Promise<T>,
  project: { id: string; dir: string },
  target: 'requisitos' | 'arquitetura' | 'roadmap',
): Promise<void> {
  const stages = ['ata', 'requisitos', 'arquitetura', 'roadmap'];
  for (const stage of stages.slice(0, stages.indexOf(target))) {
    await js(`window.api.projects.approve(${JSON.stringify(project.id)}, '${stage}', 'Revisora')`);
  }
}

export async function commitExample(
  js: <T>(code: string) => Promise<T>,
  project: { id: string; dir: string },
  target: 'requisitos' | 'arquitetura' | 'roadmap',
  message: string,
): Promise<void> {
  const ata = join(project.dir, 'ata', 'ata.md');
  if (!existsSync(ata)) writeFileSync(ata, '# Ata\n\nPedidos com confirmação e aprovação.', { flag: 'wx' });
  await new GitRepo(project.dir).commitAll(message);
  await approvePrevious(js, project, target);
}

/** Um WAV mudo, mono, 16 kHz e 16 bits. */
export function silence(seconds: number): Buffer {
  const rate = 16_000;
  const wav = Buffer.alloc(44 + seconds * rate * 2);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(rate, 24);
  wav.writeUInt32LE(rate * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(wav.length - 44, 40);
  return wav;
}
