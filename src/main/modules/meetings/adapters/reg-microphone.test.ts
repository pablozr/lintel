import type { execFile } from 'node:child_process';
import { describe, expect, it, vi } from 'vitest';
import { regMicrophoneReader } from './reg-microphone';

type Done = (error: Error | null, stdout: string) => void;
const fake = (error: Error | null, stdout = '') =>
  vi.fn((_file: string, _args: string[], _options: object, done: Done) => done(error, stdout));
const signal = new AbortController().signal;

describe('regMicrophoneReader', () => {
  it('só consulta, pelo reg.exe do System32, sem shell, escondido e com prazo', async () => {
    const run = fake(null, 'saída');
    await expect(regMicrophoneReader(run as unknown as typeof execFile, 'win32').read(signal)).resolves.toBe('saída');
    const [file, args, options] = run.mock.calls[0]!;
    expect(file).toMatch(/[\\/]System32[\\/]reg\.exe$/);
    expect(args[0]).toBe('query');
    expect(args.at(-1)).toBe('/s');
    expect(options).toMatchObject({ windowsHide: true, timeout: 5_000, signal });
    expect(options).not.toHaveProperty('shell');
  });

  it('repassa a falha da consulta', async () => {
    const reader = regMicrophoneReader(fake(new Error('não achou')) as unknown as typeof execFile, 'win32');
    await expect(reader.read(signal)).rejects.toThrow('não achou');
  });

  it('fora do Windows não roda nada', async () => {
    const run = fake(null);
    await expect(regMicrophoneReader(run as unknown as typeof execFile, 'linux').read(signal)).rejects.toThrow();
    expect(run).not.toHaveBeenCalled();
  });
});
