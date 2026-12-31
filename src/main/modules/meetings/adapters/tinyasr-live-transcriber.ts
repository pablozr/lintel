import { constants, setPriority } from 'node:os';
import { join } from 'node:path';
import { utilityProcess } from 'electron';
import { SAMPLE_RATE, type Track } from '../../../../shared/contracts';
import type { LiveListener, LiveSession, LiveTranscriber } from '../ports';
import type { LiveJob, LiveMessage } from './live-job';
import { ensureModels, missingBytes } from './model-files';
import { TINYASR_FILES } from './tinyasr-engine';

/** O texto ao vivo com o TinyASR (ADR-0050), num processo só dele, que vive enquanto a reunião grava. */
export class TinyAsrLiveTranscriber implements LiveTranscriber {
  /** Pasta própria: o `ensureModels` faz um download por vez em cada uma, e este não pode segurar os da passada final. */
  private readonly dir: string;

  constructor(
    private readonly workerPath: string,
    modelsDir: string,
  ) {
    this.dir = join(modelsDir, 'tinyasr');
  }

  missing(): Promise<number> {
    return missingBytes(this.dir, TINYASR_FILES);
  }

  prepare(onProgress: (fraction: number) => void, signal: AbortSignal): Promise<void> {
    return ensureModels(this.dir, TINYASR_FILES, onProgress, signal);
  }

  open(tracks: readonly Track[], listener: LiveListener): LiveSession {
    const child = utilityProcess.fork(this.workerPath, [], { serviceName: 'Lintel: texto ao vivo', stdio: 'ignore' });
    const waiting = new Map<Track, number>(tracks.map((track) => [track, 0]));
    // Antes do spawn não há processo para receber nem para matar.
    let queue: LiveJob[] | null = [{ type: 'open', dir: this.dir, tracks }];
    let closed = false;

    const close = () => {
      if (closed) return;
      closed = true;
      if (!queue) child.kill();
    };
    const fail = (reason: string) => {
      if (closed) return;
      close();
      listener.failed(new Error(`O texto ao vivo parou: ${reason}.`));
    };
    child.once('spawn', () => {
      const jobs = queue ?? [];
      queue = null;
      if (closed) return void child.kill();
      try {
        if (child.pid) setPriority(child.pid, constants.priority.PRIORITY_BELOW_NORMAL);
      } catch {
        // Sem permissão para baixar a prioridade: segue na normal.
      }
      for (const job of jobs) child.postMessage(job);
    });
    // Sem quem ouça, o `error` do Electron (falta de memória no processo) vira exceção no main.
    child.on('error', (type) => fail(`erro fatal no processo (${type})`));
    child.once('exit', (code) => fail(`o processo saiu com o código ${code}`));
    child.on('message', (message: LiveMessage) => {
      if (closed) return;
      if (message.type === 'error') return fail(message.error);
      waiting.set(message.track, (waiting.get(message.track) ?? 0) - message.samples);
      listener.heard(message.track, message.events);
    });

    return {
      push(track, pcm) {
        if (closed) return;
        waiting.set(track, (waiting.get(track) ?? 0) + pcm.length);
        const job: LiveJob = { type: 'audio', track, pcm };
        if (queue) queue.push(job);
        else child.postMessage(job);
      },
      behindMs: () => (Math.max(0, ...waiting.values()) / SAMPLE_RATE) * 1000,
      close,
    };
  }
}
