import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { wavHeader } from '../domain/wav';
import { WhisperTranscriber } from './whisper-transcriber';

it('dispensa o CLI só no silêncio digital, até em uma janela no meio do WAV', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'lintel-silencio-'));
  const path = join(dir, 'mic.wav');
  const whisper = new WhisperTranscriber(dir, dir); // Sem executáveis: qualquer chamada dá ENOENT.
  const signal = new AbortController().signal;
  const pcm = Buffer.alloc(32_000 * 10);
  const save = () => writeFile(path, Buffer.concat([wavHeader(pcm.length), pcm]));
  try {
    await save();
    expect(await whisper.speech(path, signal)).toEqual([]);
    await expect(whisper.speech(path, AbortSignal.abort())).rejects.toMatchObject({ name: 'AbortError' });
    pcm[pcm.length - 2] = 1;
    await save();
    await expect(whisper.speech(path, signal)).rejects.toMatchObject({ code: 'ENOENT' });
    const window = { startMs: 1000, endMs: 9000 };
    expect(await whisper.transcribe(path, window, { model: 'small' }, signal)).toEqual([]);
    await expect(whisper.measure(path, window, 'small', signal)).rejects.toMatchObject({ code: 'ENOENT' });
    await expect(whisper.transcribe(path, { ...window, endMs: 10000 }, { model: 'small' }, signal)).rejects.toMatchObject({ code: 'ENOENT' });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
