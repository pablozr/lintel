// Processo do texto ao vivo (utilityProcess, ADR-0050). O motor é síncrono: aqui ele não trava o
// main. Recebe os pedaços das trilhas enquanto a reunião grava e responde o que ouviu em cada um.
import type { Track } from '../../../../shared/contracts';
import type { LiveJob, LiveMessage } from './live-job';
import { loadTinyAsr, type TinyAsrSession } from './tinyasr-engine';

const reply = (message: LiveMessage) => process.parentPort.postMessage(message);

// Os pedaços que chegam durante a carga esperam nesta fila, na ordem.
let sessions: Promise<Map<Track, TinyAsrSession>> | undefined;

async function open(job: Extract<LiveJob, { type: 'open' }>) {
  const session = await loadTinyAsr(job.dir);
  return new Map(job.tracks.map((track) => [track, session()]));
}

async function run(job: LiveJob): Promise<void> {
  if (job.type === 'open') {
    sessions = open(job);
    await sessions;
    return;
  }
  const session = (await sessions)?.get(job.track);
  if (!session) throw new Error('trilha sem sessão');
  reply({ type: 'heard', track: job.track, samples: job.pcm.length, events: session.push(job.pcm) });
}

process.parentPort.on('message', ({ data }: { data: LiveJob }) => {
  run(data).catch((error: unknown) => reply({ type: 'error', error: error instanceof Error ? error.message : String(error) }));
});
