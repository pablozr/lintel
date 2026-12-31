import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { app } from 'electron';
import type { AudioChunkAck, DraftLine, MeetingSummary } from '../../shared/contracts';

const SECOND_BYTES = 32_000;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * O texto ao vivo com o motor de verdade (ADR-0050): duas trilhas de WAV entram pelo IPC em tempo real,
 * como o gravador as manda. No fim, o processo do motor é morto de fora e a gravação tem de seguir.
 */
export async function liveThroughIpc(
  js: <T>(code: string) => Promise<T>,
  project: { id: string; dir: string },
  report: Record<string, unknown>,
  checks: Record<string, boolean>,
): Promise<void> {
  const wavs = [process.env['LINTEL_SMOKE_WAV'], process.env['LINTEL_SMOKE_WAV_SISTEMA']];
  if (!wavs[0] || !wavs[1]) throw new Error('faltam LINTEL_SMOKE_WAV e LINTEL_SMOKE_WAV_SISTEMA');
  const [mic, system] = wavs.map((path) => readFileSync(path!).subarray(44)) as [Buffer, Buffer];
  const loops = Math.floor(Math.min(mic.length, system.length) / SECOND_BYTES);
  const seconds = Number(process.env['LINTEL_SMOKE_SECONDS'] ?? 60);
  const second = (audio: Buffer, i: number) => audio.subarray((i % loops) * SECOND_BYTES, ((i % loops) + 1) * SECOND_BYTES).toString('base64');
  const worker = () => app.getAppMetrics().find((m) => m.type === 'Utility' && m.name === 'Lintel: texto ao vivo');

  const meeting = await js<MeetingSummary>(
    `window.api.meetings.start(${JSON.stringify({ projectId: project.id, mode: 'online', headphones: true, micLabel: 'WAV' })})`,
  );
  const send = (i: number) =>
    js<AudioChunkAck>(`(() => {
      const bytes = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0)).buffer;
      return window.api.meetings.chunk({ meetingId: ${JSON.stringify(meeting.id)}, sampleIndex: ${i * 16_000}, perfNow: performance.now(),
        mic: bytes('${second(mic, i)}'), sistema: bytes('${second(system, i)}') });
    })()`);

  const lines = new Map<string, DraftLine>();
  const memoryMb: number[] = [];
  const cpu: number[] = [];
  let slowestAckMs = 0;
  let firstTextAt: number | null = null;
  const began = Date.now();
  for (let i = 0; i < seconds; i++) {
    await sleep(began + i * 1000 - Date.now());
    const sent = Date.now();
    const ack = await send(i);
    slowestAckMs = Math.max(slowestAckMs, Date.now() - sent);
    for (const line of ack.draft) lines.set(line.id, line);
    if (ack.draft.length) firstTextAt ??= i;
    if (i % 30 === 29) {
      const metrics = worker();
      memoryMb.push(Math.round((metrics?.memory.workingSetSize ?? 0) / 1024));
      cpu.push(Math.round(metrics?.cpu.percentCPUUsage ?? 0));
    }
  }
  const shown = [...lines.values()].filter((l) => l.text);
  const lastText = Math.max(...shown.map((l) => l.at));
  report['aoVivo'] = { segundos: seconds, primeiroTexto: firstTextAt, linhas: shown.length, ultimaLinha: lastText, respostaMaisLentaMs: slowestAckMs, memoriaMb: memoryMb, cpu, amostra: shown.slice(0, 6).map((l) => `${l.at.toFixed(1)} ${l.track} ${l.text}`) };
  checks['ouviuAsDuasTrilhas'] = new Set(shown.map((l) => l.track)).size === 2;
  checks['acompanhou'] = worker() !== undefined && lastText > seconds - 30;
  checks['respostaRapida'] = slowestAckMs < 1000;

  const wav = join(project.dir, 'reunioes', meeting.id, 'mic.wav');
  const size = () => (existsSync(wav) ? statSync(wav).size : 0);
  const pid = worker()?.pid;
  const before = size();
  if (pid) process.kill(pid);
  await sleep(1000);
  for (let i = seconds; i < seconds + 3; i++) for (const line of (await send(i)).draft) lines.set(line.id, line);
  checks['quedaNaoParaAGravacao'] = size() === before + 3 * SECOND_BYTES && worker() === undefined;
  checks['palpitesSairam'] = [...lines.values()].every((l) => !l.partial);
  await js(`window.api.meetings.stop(${JSON.stringify({ meetingId: meeting.id, notes: [] })})`);
}
