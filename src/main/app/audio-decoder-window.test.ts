import { mkdtemp, rm, truncate, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// A janela falsa faz o papel de um processo de decodificação comprometido: chama os canais como quiser.
const windows = vi.hoisted(() => [] as FakeWindow[]);
/** O que a sessão da janela e a janela receberam de configuração. */
const config = vi.hoisted(() => new Map<string, unknown>());
interface FakeWindow {
  handlers: Map<string, (event: unknown, ...args: unknown[]) => unknown>;
  listeners: Map<string, () => void>;
  destroyed: boolean;
  call(channel: string, ...args: unknown[]): Promise<unknown>;
}

vi.mock('electron', () => ({
  net: {},
  protocol: {},
  shell: {},
  nativeTheme: {},
  desktopCapturer: {},
  session: {
    fromPartition: (partition: string) => {
      const keep = (name: string) => (value: unknown) => void config.set(name, value);
      config.set('partition', partition);
      return {
        protocol: { handle: (_scheme: string, handler: unknown) => config.set('protocol', handler) },
        webRequest: { onBeforeRequest: keep('request') },
        on: (event: string, listener: unknown) => config.set(event, listener),
        setPermissionRequestHandler: keep('permission'),
        setPermissionCheckHandler: keep('check'),
        setDevicePermissionHandler: keep('device'),
        setProxy: async (value: unknown) => keep('proxy')(value),
      };
    },
  },
  BrowserWindow: class {
    handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>();
    listeners = new Map<string, () => void>();
    destroyed = false;
    webContents = {
      ipc: { handle: (channel: string, listener: (event: unknown) => unknown) => this.handlers.set(channel, listener) },
      once: (event: string, listener: () => void) => this.listeners.set(event, listener),
      on: () => undefined,
      setWindowOpenHandler: () => undefined,
      setWebRTCIPHandlingPolicy: (policy: string) => void config.set('webrtc', policy),
    };
    constructor() {
      windows.push(this);
    }
    once(event: string, listener: () => void) {
      this.listeners.set(event, listener);
    }
    async loadURL(url: string) {
      if (url === 'falha') throw new Error('ERR_FAILED (-2) loading');
    }
    isDestroyed() {
      return this.destroyed;
    }
    destroy() {
      this.destroyed = true;
    }
    async call(channel: string, ...args: unknown[]) {
      return this.handlers.get(channel)!({}, ...args);
    }
  },
}));

const { HiddenWindowAudioDecoder, DECODER_URL } = await import('./audio-decoder-window');

let dir: string;
let path: string;
beforeEach(async () => {
  windows.length = 0;
  dir = await mkdtemp(join(tmpdir(), 'lintel-decoder-'));
  path = join(dir, 'a.wav');
  await writeFile(path, Uint8Array.from({ length: 100 }, (_, i) => i));
});
afterEach(async () => {
  vi.useRealTimers();
  await rm(dir, { recursive: true, force: true });
});

async function start(onPcm: (pcm: Uint8Array) => Promise<void> = async () => undefined, controller = new AbortController()) {
  const result = new HiddenWindowAudioDecoder().decode(path, onPcm, controller.signal);
  // Só o tratamento da rejeição; cada teste confere o resultado.
  result.catch(() => undefined);
  await vi.waitFor(() => expect(windows[0]?.handlers.size).toBeGreaterThan(0));
  return { result, win: windows[0]! };
}

describe('HiddenWindowAudioDecoder', () => {
  it('a janela usa uma sessão só dela, sem permissão, sem rede e com CSP', async () => {
    const { result, win } = await start();
    await win.call('decode:done', { error: null, seconds: null });
    await result;

    // Sem `persist:`, a sessão fica em memória.
    expect(config.get('partition')).toBe('lintel-decoder');
    const answer = (name: string, ...args: unknown[]) => {
      let response: unknown;
      (config.get(name) as (...all: unknown[]) => void)(...args, (value: unknown) => (response = value));
      return response;
    };
    expect(answer('permission', null, 'media')).toBe(false);
    expect((config.get('check') as () => boolean)()).toBe(false);
    expect((config.get('device') as () => boolean)()).toBe(false);
    expect(answer('request', { url: DECODER_URL })).toEqual({ cancel: false });
    for (const url of ['https://exemplo.invalid/', 'app://renderer/', `${DECODER_URL}outra`])
      expect(answer('request', { url })).toEqual({ cancel: true });
    const page = (config.get('protocol') as (request: { url: string }) => Response)({ url: DECODER_URL });
    expect(page.headers.get('content-security-policy')).toContain("default-src 'none'");
    expect(config.get('proxy')).toMatchObject({ mode: 'fixed_servers', proxyBypassRules: '<-loopback>' });
    expect(config.get('webrtc')).toBe('disable_non_proxied_udp');
    const preventDefault = vi.fn();
    (config.get('will-download') as (event: unknown) => void)({ preventDefault });
    expect(preventDefault).toHaveBeenCalled();
  });

  it('entrega o tamanho e as faixas pedidas, nunca o caminho', async () => {
    const { result, win } = await start();
    const job = await win.call('decode:job');
    expect(job).toMatchObject({ size: 100, mode: 'decode' });
    expect(JSON.stringify(job)).not.toContain('a.wav');
    expect([...((await win.call('decode:read', 10, 13)) as Uint8Array)]).toEqual([10, 11, 12]);
    await win.call('decode:done', { error: null, seconds: 5 });
    await expect(result).resolves.toEqual({ seconds: 5 });
    expect(win.destroyed).toBe(true);
  });

  it.each([
    [-1, 5],
    [5, 4],
    [0, 101],
    [0.5, 3],
    ['0', 3],
    [0, Infinity],
  ])('recusa a faixa forjada %s–%s', async (from, to) => {
    const { result, win } = await start();
    await expect(win.call('decode:read', from, to)).rejects.toThrow('faixa inválida');
    await win.call('decode:done', { error: null, seconds: null });
    await result;
  });

  it.each([
    ['texto', 'abc'],
    ['ímpar', new Uint8Array(3)],
    ['grande demais', new Uint8Array(1024 * 1024 + 2)],
  ])('recusa um bloco de PCM forjado: %s', async (_name, pcm) => {
    const onPcm = vi.fn(async () => undefined);
    const { result, win } = await start(onPcm);
    await win.call('decode:pcm', pcm);
    await expect(result).rejects.toThrow('danificado');
    expect(onPcm).not.toHaveBeenCalled();
  });

  it.each([undefined, null, {}, { error: 'toString' }, { error: 42 }])('um resultado forjado (%j) vira erro', async (value) => {
    const { result, win } = await start();
    await win.call('decode:done', value);
    await expect(result).rejects.toThrow('danificado');
  });

  it('mantém o erro de quem grava (disco cheio)', async () => {
    const full = Object.assign(new Error('ENOSPC'), { code: 'ENOSPC' });
    const { result, win } = await start(async () => {
      throw full;
    });
    await win.call('decode:pcm', new Uint8Array(2));
    await expect(result).rejects.toBe(full);
  });

  it('cancelar espera o bloco que está sendo gravado antes de devolver', async () => {
    const controller = new AbortController();
    let release!: () => void;
    let written = false;
    const { result, win } = await start(async () => {
      await new Promise<void>((done) => (release = done));
      written = true;
    }, controller);
    void win.call('decode:pcm', new Uint8Array(2));
    controller.abort();
    let settled = false;
    void result.catch(() => (settled = true));
    await new Promise((done) => setTimeout(done, 20));
    expect(settled).toBe(false);
    release();
    await expect(result).rejects.toThrow(/abort/i);
    expect(written).toBe(true);
    expect(win.destroyed).toBe(true);
  });

  it.each(['render-process-gone', 'closed'])('%s antes do fim vira erro', async (event) => {
    const { result, win } = await start();
    win.listeners.get(event)!();
    await expect(result).rejects.toThrow('danificado');
  });

  it('desiste de uma janela que parou de responder', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const { result } = await start();
    await vi.advanceTimersByTimeAsync(61_000);
    await expect(result).rejects.toThrow('danificado');
  });

  it('recusa um arquivo vazio sem abrir janela', async () => {
    await writeFile(path, '');
    await expect(new HiddenWindowAudioDecoder().probe(path)).rejects.toThrow('nenhum som');
    expect(windows).toHaveLength(0);
  });

  it('um arquivo que encolhe durante a leitura vira erro, não silêncio', async () => {
    const { result, win } = await start();
    await truncate(path, 50);
    await expect(win.call('decode:read', 40, 80)).rejects.toThrow();
    await win.call('decode:done', { error: 'corrompido' });
    await expect(result).rejects.toThrow('danificado');
  });

  it('corta uma janela que pede leituras demais ao mesmo tempo', async () => {
    const { result, win } = await start();
    const reads = Array.from({ length: 40 }, () => win.call('decode:read', 0, 100).catch(() => 'recusada'));
    expect(await Promise.all(reads)).toContain('recusada');
    await expect(result).rejects.toThrow('danificado');
  });

  it('corta uma janela que relê o arquivo sem parar', async () => {
    await writeFile(path, new Uint8Array(32 * 1024 * 1024));
    const { result, win } = await start();
    let refused = false;
    // Reler algumas vezes é normal (as amostras e os tempos dos pacotes); centenas de vezes, não.
    for (let i = 0; i < 100 && !refused; i++) await win.call('decode:read', 0, 32 * 1024 * 1024).catch(() => (refused = true));
    expect(refused).toBe(true);
    await expect(result).rejects.toThrow('danificado');
  });

  it('a conferência do cabeçalho tem tempo máximo, mesmo com a janela pedindo leituras', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const result = new HiddenWindowAudioDecoder().probe(path);
    result.catch(() => undefined);
    await vi.waitFor(() => expect(windows[0]?.handlers.size).toBeGreaterThan(0));
    for (let i = 0; i < 5; i++) {
      await vi.advanceTimersByTimeAsync(30_000);
      await windows[0]!.call('decode:job');
    }
    await expect(result).rejects.toThrow('danificado');
  });

  it('a janela que não carrega vira mensagem própria, sem o erro cru', async () => {
    const decoder = new HiddenWindowAudioDecoder('falha');
    await expect(decoder.probe(path)).rejects.toThrow('danificado');
  });
});
