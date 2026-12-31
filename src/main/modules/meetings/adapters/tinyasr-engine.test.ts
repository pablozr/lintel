import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { liveEvents, loadTinyAsr } from './tinyasr-engine';

const word = { text: 'Oi', start: 0.2, end: 0.4 };

it('traduz o que o motor responde, e deixa de fora o que o app não usa', () => {
  const json = JSON.stringify([
    { type: 'commit', words: [word] },
    { type: 'partial', open: [word], tail: [{ ...word, text: 'gente' }] },
    { type: 'eou', at: 1.5, p: 0.9 },
    { type: 'eou', at: 1.7, p: 0.2 },
    { type: 'replace', words: [word] },
  ]);
  expect(liveEvents(json)).toEqual([
    { type: 'firmes', words: [word] },
    { type: 'provisorias', words: [word, { ...word, text: 'gente' }] },
    { type: 'fim', at: 1.5 },
  ]);
  expect(liveEvents('')).toEqual([]);
});

// Roda o motor de verdade: precisa de uma pasta com os arquivos do TinyASR (LINTEL_LIVE_MODELS) e de um
// WAV 16 kHz com fala em português (LINTEL_WHISPER_WAV). Fora disso, é pulado: não roda no CI.
const models = process.env['LINTEL_LIVE_MODELS'];
const wav = process.env['LINTEL_WHISPER_WAV'];
describe.skipIf(!models || !wav)('TinyASR de verdade', () => {
  it('ouve duas trilhas em sessões separadas, com o mesmo resultado para o mesmo áudio', async () => {
    const open = await loadTinyAsr(models!);
    const sessions = [open(), open()];
    const audio = readFileSync(wav!).subarray(44);
    const heard = sessions.map(() => [] as string[]);
    for (let at = 0; at < Math.min(audio.length, 32_000 * 60); at += 32_000) {
      const pcm = new Int16Array(Uint8Array.from(audio.subarray(at, at + 32_000)).buffer);
      for (const [i, session] of sessions.entries())
        for (const event of session.push(pcm)) if (event.type === 'firmes') heard[i]!.push(...event.words.map((w) => w.text));
    }
    console.log(heard[0]!.join(' '));
    expect(heard[0]!.length).toBeGreaterThan(10);
    expect(heard[1]).toEqual(heard[0]);
  }, 120_000);
});
