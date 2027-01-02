import { beforeEach, expect, it, vi } from 'vitest';
import type { MeetingsDeps } from '../modules/meetings';
import { serveMeetingAudio } from './meeting-audio-protocol';

const served = vi.hoisted(() => ({ handler: null as ((request: Request) => Promise<Response>) | null }));
vi.mock('electron', () => ({ protocol: { handle: (_scheme: string, handler: typeof served.handler) => void (served.handler = handler) } }));

const SAMPLES = 100;
let present: boolean;

beforeEach(() => {
  present = true;
  serveMeetingAudio({
    projectDir: () => 'projeto',
    files: {
      exists: async () => false,
      trackSamples: async (path: string) => (present && path.endsWith('mic.wav') ? SAMPLES : null),
      readSamples: async (_path: string, samples: number) => new Int16Array(samples),
    },
  } as unknown as MeetingsDeps);
});

const ask = (range: string) => served.handler!(new Request('lintel-audio://reuniao/p/2026-03-10-1000?7', { headers: { range } }));

it('serve o trecho pedido, com qualquer busca na URL', async () => {
  const response = await ask('bytes=44-');
  expect([response.status, (await response.arrayBuffer()).byteLength]).toEqual([206, SAMPLES * 2]);
});

it('o arquivo que sumiu é um erro de rede, e não uma resposta com corpo, que o Chromium leria como som', async () => {
  present = false;
  const response = await ask('bytes=100-');
  expect([response.type, response.body]).toEqual(['error', null]);
});
