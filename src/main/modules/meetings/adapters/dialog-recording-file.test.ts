import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('electron', () => ({ BrowserWindow: {}, dialog: {} }));

const { DialogRecordingFile } = await import('./dialog-recording-file');

function chunk(id: string, data: Buffer, declared = data.length): Buffer {
  const header = Buffer.alloc(8);
  header.write(id, 0, 'ascii');
  header.writeUInt32LE(declared >>> 0, 4);
  return Buffer.concat([header, data, Buffer.alloc(data.length % 2)]);
}
const riff = (magic: string, ...chunks: Buffer[]) => chunk(magic, Buffer.concat([Buffer.from('WAVE'), ...chunks]));
const fmt = chunk('fmt ', Buffer.alloc(16));
const audio = Buffer.alloc(1000);

let dir: string;
beforeEach(async () => (dir = await mkdtemp(join(tmpdir(), 'lintel-escolha-'))));
afterEach(() => rm(dir, { recursive: true, force: true }));

async function truncated(content: Buffer): Promise<boolean | undefined> {
  const path = join(dir, 'a.wav');
  await writeFile(path, content);
  return (await new DialogRecordingFile(async () => path).choose())?.truncated;
}

describe('DialogRecordingFile', () => {
  it.each([
    ['inteiro', riff('RIFF', fmt, chunk('data', audio)), false],
    ['cortado', riff('RIFF', fmt, chunk('data', audio)).subarray(0, 600), true],
    ['cortado, com um bloco de tamanho ímpar antes do áudio', riff('RIFF', fmt, chunk('LIST', Buffer.alloc(7)), chunk('data', audio, 5000)), true],
    ['com outro bloco depois do áudio', riff('RIFF', fmt, chunk('data', audio), chunk('LIST', Buffer.alloc(8))), false],
    ['de streaming, com tamanho 0', riff('RIFF', fmt, chunk('data', audio, 0)), false],
    ['de streaming, com tamanho 0xFFFFFFFF', riff('RIFF', fmt, chunk('data', audio, 0xffffffff)), false],
    ['RF64, que guarda o tamanho em outro bloco', riff('RF64', fmt, chunk('data', audio, 0xffffffff)), false],
    ['que não é WAV', Buffer.from('isto não é um wav '.repeat(20)), false],
    ['menor que o cabeçalho', Buffer.from('RIFF'), false],
  ])('WAV %s', async (_name, content, expected) => {
    expect(await truncated(content)).toBe(expected);
  });
});
