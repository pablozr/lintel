import { open } from 'node:fs/promises';
import { BrowserWindow, type IpcMainInvokeEvent } from 'electron';
import { decodeChannels, type DecodeJob, type DecodeResult } from '../../shared/audio/decode-protocol';
import { SAMPLE_RATE } from '../../shared/contracts';
import { recordingError, type AudioDecoding } from '../modules/meetings';
import { DECODER_PATH, rendererOrigin } from './renderer-protocol';
import { secureWebPreferences } from './window';

/** Sem nenhum pedido da janela por este tempo, o arquivo é dado como danificado. */
const SILENCE_MS = 60_000;
const MAX_READ = 64 * 1024 * 1024;
const MAX_BLOCK = 1024 * 1024;

/**
 * Decodifica numa janela oculta e descartável, para a principal não travar e um arquivo hostil não
 * alcançar nada: ela é sandbox, só conhece o tamanho do arquivo e pede faixas dele. O caminho fica
 * aqui, e os canais são da própria janela: nenhuma outra os alcança (ADR-0046).
 */
export class HiddenWindowAudioDecoder implements AudioDecoding {
  constructor(private readonly url = `${rendererOrigin}${DECODER_PATH}`) {}

  async probe(path: string): Promise<{ seconds: number | null }> {
    return this.run(path, 'probe', async () => undefined, new AbortController().signal);
  }

  decode(path: string, onPcm: (pcm: Uint8Array) => Promise<void>, signal: AbortSignal): Promise<{ seconds: number | null }> {
    return this.run(path, 'decode', onPcm, signal);
  }

  private async run(
    path: string,
    mode: DecodeJob['mode'],
    onPcm: (pcm: Uint8Array) => Promise<void>,
    signal: AbortSignal,
  ): Promise<{ seconds: number | null }> {
    signal.throwIfAborted();
    const file = await open(path, 'r');
    let win: BrowserWindow | null = null;
    let watchdog: NodeJS.Timeout | undefined;
    let onAbort: (() => void) | undefined;
    // O bloco que está sendo gravado: só se devolve o controle depois dele, para a limpeza não correr junto.
    let writing: Promise<void> = Promise.resolve();
    let over = false;
    try {
      const { size } = await file.stat();
      if (!size) throw recordingError('vazio');
      signal.throwIfAborted();
      win = new BrowserWindow({
        show: false,
        webPreferences: { ...secureWebPreferences('decode-preload.js'), backgroundThrottling: false },
      });
      const { webContents } = win;
      const maxBytes = 8 * 60 * 60 * SAMPLE_RATE * 2;
      let received = 0;
      return await new Promise((resolve, reject) => {
        const alive = () => {
          clearTimeout(watchdog);
          watchdog = setTimeout(() => reject(recordingError('corrompido')), SILENCE_MS);
        };
        const handle = (channel: string, listener: (...args: unknown[]) => unknown) =>
          webContents.ipc.handle(channel, (_event: IpcMainInvokeEvent, ...args: unknown[]) => {
            alive();
            return listener(...args);
          });
        handle(decodeChannels.job, () => ({ size, mode, outRate: SAMPLE_RATE, maxSeconds: maxBytes / SAMPLE_RATE / 2 }) satisfies DecodeJob);
        handle(decodeChannels.read, async (start, end) => {
          if (!isRange(start, end, size)) throw new Error('faixa inválida');
          const out = new Uint8Array((end as number) - (start as number));
          // Um pedido que chega com o arquivo já fechado (cancelamento) não é erro.
          await file.read(out, 0, out.length, start as number).catch((error: unknown) => {
            if (!over) throw error;
          });
          return out;
        });
        handle(decodeChannels.pcm, async (pcm) => {
          if (!(pcm instanceof Uint8Array) || pcm.length % 2 || pcm.length > MAX_BLOCK || (received += pcm.length) > maxBytes) {
            reject(recordingError('corrompido'));
            return;
          }
          // Gravar pode demorar: o silêncio da janela enquanto espera não conta.
          clearTimeout(watchdog);
          writing = onPcm(pcm).then(alive, reject);
          await writing;
        });
        handle(decodeChannels.done, (value) => {
          const result = (value ?? {}) as DecodeResult;
          if (result.error !== null) reject(recordingError(result.error));
          else resolve({ seconds: typeof result.seconds === 'number' && result.seconds > 0 ? result.seconds : null });
        });
        // Fechada ou caída antes do fim: o áudio não saiu inteiro.
        webContents.once('render-process-gone', () => reject(recordingError('corrompido')));
        win!.once('closed', () => reject(recordingError('corrompido')));
        onAbort = () => reject(signal.reason);
        signal.addEventListener('abort', onAbort, { once: true });
        webContents.on('will-navigate', (event) => event.preventDefault());
        webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
        alive();
        win!.loadURL(this.url).catch(reject);
      });
    } finally {
      over = true;
      clearTimeout(watchdog);
      if (onAbort) signal.removeEventListener('abort', onAbort);
      if (win && !win.isDestroyed()) win.destroy();
      await writing;
      await file.close();
    }
  }
}

function isRange(start: unknown, end: unknown, size: number): boolean {
  return Number.isInteger(start) && Number.isInteger(end) && (start as number) >= 0 && (start as number) <= (end as number)
    && (end as number) <= size && (end as number) - (start as number) <= MAX_READ;
}
