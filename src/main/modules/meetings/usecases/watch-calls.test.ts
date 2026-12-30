import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CALL_POLL_MS, watchCalls } from './watch-calls';

const ROOT = 'HKEY_CURRENT_USER\\Software\\Microsoft\\Windows\\CurrentVersion\\CapabilityAccessManager\\ConsentStore\\microphone';
const idle = `${ROOT}\r\n    Value    REG_SZ    Allow\r\n`;
function busy(): string {
  const start = ((BigInt(Date.now()) + 11_644_473_600_000n) * 10_000n).toString(16);
  return `${idle}\r\n${ROOT}\\MSTeams_8wekyb3d8bbwe\r\n    LastUsedTimeStart    REG_QWORD    0x${start}\r\n    LastUsedTimeStop    REG_QWORD    0x0\r\n`;
}

function setup() {
  const pending: { resolve(output: string): void; reject(error: Error): void; signal: AbortSignal }[] = [];
  const notify = vi.fn();
  let recording = false;
  const watcher = watchCalls({
    microphone: { read: (signal) => new Promise((resolve, reject) => pending.push({ resolve, reject, signal })) },
    notify,
    recording: () => recording,
    now: () => Date.now(),
  });
  /** Responde a consulta em curso e anda até a próxima. */
  const answer = async (output: string | Error) => {
    const read = pending.at(-1)!;
    if (output instanceof Error) read.reject(output);
    else read.resolve(output);
    await vi.advanceTimersByTimeAsync(CALL_POLL_MS);
  };
  const turn = async (on: boolean) => {
    watcher.set(on);
    await vi.advanceTimersByTimeAsync(0);
  };
  return { watcher, pending, notify, answer, turn, record: (on: boolean) => (recording = on) };
}

const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
beforeEach(() => vi.useFakeTimers({ now: Date.parse('2026-12-29T12:00:00Z') }));
afterEach(() => {
  vi.useRealTimers();
  warn.mockClear();
});

describe('watchCalls', () => {
  it('avisa uma vez quando a chamada começa, sem gravar nada', async () => {
    const { notify, answer, turn } = setup();
    await turn(true);
    await answer(idle);
    await answer(busy());
    await answer(busy());
    expect(notify).toHaveBeenCalledExactlyOnceWith('Lintel', 'Parece que você entrou numa reunião. Gravar?');
  });

  it('não avisa enquanto o Lintel grava, nem depois que ele para com a chamada em curso', async () => {
    const { notify, answer, turn, record } = setup();
    await turn(true);
    await answer(idle);
    record(true);
    await answer(busy());
    record(false);
    await answer(busy());
    expect(notify).not.toHaveBeenCalled();
  });

  it('uma falha não avisa, não apaga o que sabia e vai uma vez para o log', async () => {
    const { notify, answer, turn } = setup();
    await turn(true);
    await answer(new Error('tempo esgotado'));
    await answer(new Error('tempo esgotado'));
    await answer(busy());
    expect(notify).not.toHaveBeenCalled();
    for (let i = 0; i < 6; i++) await answer(new Error('tempo esgotado'));
    await answer(busy());
    expect(notify).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledOnce();
  });

  it('nunca tem duas consultas ao mesmo tempo, nem desligando e ligando', async () => {
    const { pending, turn } = setup();
    await turn(true);
    await vi.advanceTimersByTimeAsync(CALL_POLL_MS * 5);
    await turn(false);
    await turn(true);
    expect(pending).toHaveLength(1);
    expect(pending[0]?.signal.aborted).toBe(true);
    pending[0]?.reject(new Error('abortada'));
    await vi.advanceTimersByTimeAsync(0);
    expect(pending).toHaveLength(2);
    expect(warn).not.toHaveBeenCalled();
  });

  it('desligar para as consultas e ignora a que estava em curso', async () => {
    const { notify, pending, answer, turn } = setup();
    await turn(true);
    await answer(idle);
    await turn(false);
    await answer(busy());
    await vi.advanceTimersByTimeAsync(CALL_POLL_MS * 5);
    expect(pending).toHaveLength(2);
    expect(notify).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('desligar entre consultas cancela a próxima, e ligar de novo recomeça do zero', async () => {
    const { notify, pending, answer, turn } = setup();
    await turn(true);
    await turn(true);
    await answer(idle);
    await turn(false);
    expect(vi.getTimerCount()).toBe(0);
    pending.at(-1)?.reject(new Error('abortada'));
    pending.length = 0;
    await turn(true);
    await answer(busy());
    expect(notify).not.toHaveBeenCalled();
  });

  it('um aviso que estoura não para a vigia', async () => {
    const { notify, pending, answer, turn } = setup();
    notify.mockImplementationOnce(() => {
      throw new Error('sem notificação');
    });
    await turn(true);
    await answer(idle);
    await answer(busy());
    expect(pending).toHaveLength(3);
  });

  it('falhas no meio de soltar e retomar em 20 s não avisam de novo', async () => {
    const { notify, answer, turn } = setup();
    const t0 = Date.now();
    const filetime = (ms: number) => ((BigInt(ms) + 11_644_473_600_000n) * 10_000n).toString(16);
    const teams = (start: number, stop?: number) =>
      `${idle}\r\n${ROOT}\\MSTeams_8wekyb3d8bbwe\r\n    LastUsedTimeStart    REG_QWORD    0x${filetime(t0 + start)}\r\n` +
      `    LastUsedTimeStop    REG_QWORD    0x${stop ? filetime(t0 + stop) : '0'}\r\n`;
    await turn(true);
    await answer(idle);
    await answer(teams(9_000));
    await answer(new Error('tempo esgotado'));
    await answer(teams(9_000, 25_000));
    await answer(new Error('tempo esgotado'));
    await answer(new Error('tempo esgotado'));
    await answer(teams(45_000));
    expect(notify).toHaveBeenCalledOnce();
  });
});
