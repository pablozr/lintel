import { constants, setPriority } from 'node:os';
import { utilityProcess } from 'electron';
import type { EchoCanceller, EchoInput } from '../ports';

type WorkerMessage = { progress: number } | { done: true } | { error: string };

/**
 * O AEC3 do WebRTC num `utilityProcess` de prioridade baixa (ADR-0019), como o Whisper: o
 * cancelamento de uma hora de áudio leva uns minutos de CPU e não pode travar o main.
 */
export class WebRtcEchoCanceller implements EchoCanceller {
  /** `workerPath`: o `echo-worker.js` que o build põe ao lado do main. */
  constructor(private readonly workerPath: string) {}

  cancel(input: EchoInput, onProgress: (fraction: number) => void, signal: AbortSignal): Promise<void> {
    signal.throwIfAborted();
    return new Promise((resolve, reject) => {
      const child = utilityProcess.fork(this.workerPath, [], { serviceName: 'Lintel: cancelamento de eco', stdio: 'ignore' });
      let settled = false;
      let spawned = false;
      const finish = (error?: Error) => {
        if (settled) return;
        settled = true;
        signal.removeEventListener('abort', abort);
        // Antes do spawn o `kill` não faz nada, e o processo ainda nasce: o ouvinte de spawn o mata.
        if (spawned) child.kill();
        if (error) reject(error);
        else resolve();
      };
      const abort = () => finish(signal.reason instanceof Error ? signal.reason : new Error('Cancelado.'));
      signal.addEventListener('abort', abort, { once: true });
      child.once('spawn', () => {
        spawned = true;
        if (settled) return void child.kill();
        try {
          if (child.pid) setPriority(child.pid, constants.priority.PRIORITY_BELOW_NORMAL);
        } catch {
          // Sem permissão para baixar a prioridade: segue na normal.
        }
        child.postMessage(input);
      });
      child.on('message', (message: WorkerMessage) => {
        if ('progress' in message) onProgress(message.progress);
        else if ('done' in message) finish();
        else finish(new Error(`O cancelamento de eco falhou: ${message.error}`));
      });
      // Sem quem ouça, o `error` do Electron (falta de memória no processo) vira exceção no main.
      child.on('error', (type) => finish(new Error(`O cancelamento de eco parou no meio (erro fatal no processo: ${type}).`)));
      child.once('exit', (code) => finish(new Error(`O cancelamento de eco parou no meio (código ${code}).`)));
    });
  }
}
