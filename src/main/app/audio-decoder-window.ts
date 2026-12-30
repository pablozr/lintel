import { open } from 'node:fs/promises';
import { BrowserWindow, session, type IpcMainInvokeEvent, type Session } from 'electron';
import { decodeChannels, type DecodeJob, type DecodeResult } from '../../shared/audio/decode-protocol';
import { SAMPLE_RATE } from '../../shared/contracts';
import { recordingError, type AudioDecoding } from '../modules/meetings';
import { rendererScheme } from './renderer-protocol';
import { secureWebPreferences } from './window';

/** Sem nenhum pedido da janela por este tempo, o arquivo é dado como danificado. */
const SILENCE_MS = 60_000;
/** A conferência do cabeçalho inteira: uma janela que não para de pedir não a segura para sempre. */
const PROBE_MS = 2 * 60_000;
/** O que a janela pode ter pedido e ainda não recebido. */
const MAX_PENDING_READS = 32;
/** O normal é ler o arquivo até três vezes (amostras, tempos dos pacotes, páginas do ogg). */
const readBudget = (size: number) => 8 * size + 256 * 1024 * 1024;
const MAX_READ = 64 * 1024 * 1024;
const MAX_BLOCK = 1024 * 1024;
const MAX_PENDING_BYTES = 2 * MAX_READ;

/** A origem é só dela, diferente da do app, e a sessão é em memória (sem `persist:`). */
export const DECODER_URL = `${rendererScheme}://decodificador/`;
const DECODER_PARTITION = 'lintel-decoder';
/** O preload decodifica com o WebCodecs, que não precisa de script, worker nem conexão da página. */
const DECODER_CSP = "default-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

/**
 * A sessão da janela que decodifica: serve só a página em branco, nega toda permissão e não faz
 * nenhum pedido. O bloqueio é da sessão, e não só da CSP, porque a CSP da página não vale para o preload.
 */
let isolated: Promise<Session> | null = null;
function decoderSession(): Promise<Session> {
  return (isolated ??= isolate());
}

async function isolate(): Promise<Session> {
  const own = session.fromPartition(DECODER_PARTITION);
  own.protocol.handle(rendererScheme, (request) =>
    request.url === DECODER_URL
      ? new Response('<!doctype html><title>Lintel</title>', {
          headers: { 'content-type': 'text/html', 'content-security-policy': DECODER_CSP },
        })
      : new Response(null, { status: 404 }),
  );
  own.on('will-download', (event) => event.preventDefault());
  own.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
  own.setPermissionCheckHandler(() => false);
  own.setDevicePermissionHandler(() => false);
  own.webRequest.onBeforeRequest((details, callback) => callback({ cancel: details.url !== DECODER_URL }));
  // O WebRTC não passa pelo `webRequest`: um proxy que não existe, inclusive para o próprio computador.
  // Antes da primeira janela: sem esperar, ela abriria ainda sem o proxy.
  await own.setProxy({ mode: 'fixed_servers', proxyRules: '127.0.0.1:9', proxyBypassRules: '<-loopback>' });
  return own;
}

/**
 * Decodifica numa janela oculta e descartável, para a principal não travar e um arquivo hostil não
 * alcançar nada: ela é sandbox, só conhece o tamanho do arquivo e pede faixas dele. O caminho fica
 * aqui, e os canais são da própria janela: nenhuma outra os alcança (ADR-0046).
 */
export class HiddenWindowAudioDecoder implements AudioDecoding {
  constructor(private readonly url = DECODER_URL) {}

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
    let deadline: NodeJS.Timeout | undefined;
    let onAbort: (() => void) | undefined;
    // O bloco que está sendo gravado: só se devolve o controle depois dele, para a limpeza não correr junto.
    let writing: Promise<void> = Promise.resolve();
    let over = false;
    try {
      const { size } = await file.stat();
      if (!size) throw recordingError('vazio');
      signal.throwIfAborted();
      win = await createDecoderWindow();
      signal.throwIfAborted();
      const { webContents } = win;
      const maxBytes = 8 * 60 * 60 * SAMPLE_RATE * 2;
      let received = 0;
      let asked = 0;
      let pending = 0;
      let pendingBytes = 0;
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
        const refuse = (reason: string): never => {
          reject(recordingError('corrompido'));
          throw new Error(reason);
        };
        handle(decodeChannels.read, async (start, end) => {
          if (!isRange(start, end, size)) throw new Error('faixa inválida');
          const length = (end as number) - (start as number);
          if (pending >= MAX_PENDING_READS || pendingBytes + length > MAX_PENDING_BYTES || (asked += length) > readBudget(size))
            refuse('leituras demais');
          pending++;
          pendingBytes += length;
          try {
            const out = new Uint8Array(length);
            // Um pedido que chega com o arquivo já fechado (cancelamento) não é erro.
            const read = await file.read(out, 0, length, start as number).catch((error: unknown) => {
              if (!over) throw error;
              return null;
            });
            // O arquivo encolheu: o resto viria zerado e viraria silêncio.
            if (read && read.bytesRead < length && !over) refuse('o arquivo mudou durante a leitura');
            return out;
          } finally {
            pending--;
            pendingBytes -= length;
          }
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
        alive();
        if (mode === 'probe') deadline = setTimeout(() => reject(recordingError('corrompido')), PROBE_MS);
        win!.loadURL(this.url).catch((error: unknown) => {
          console.error('A janela que decodifica não carregou:', error);
          reject(recordingError('corrompido'));
        });
      });
    } finally {
      over = true;
      clearTimeout(watchdog);
      clearTimeout(deadline);
      if (onAbort) signal.removeEventListener('abort', onAbort);
      if (win && !win.isDestroyed()) win.destroy();
      await writing;
      await file.close();
    }
  }
}

/** A janela que decodifica. O smoke passa um preload hostil para conferir o que ela alcança. */
export async function createDecoderWindow(preload?: string): Promise<BrowserWindow> {
  const webPreferences = { ...secureWebPreferences('decode-preload.js'), backgroundThrottling: false, session: await decoderSession() };
  const win = new BrowserWindow({ show: false, webPreferences: preload ? { ...webPreferences, preload } : webPreferences });
  win.webContents.setWebRTCIPHandlingPolicy('disable_non_proxied_udp');
  win.webContents.on('will-navigate', (event) => event.preventDefault());
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  return win;
}

function isRange(start: unknown, end: unknown, size: number): boolean {
  return Number.isInteger(start) && Number.isInteger(end) && (start as number) >= 0 && (start as number) <= (end as number)
    && (end as number) <= size && (end as number) - (start as number) <= MAX_READ;
}
