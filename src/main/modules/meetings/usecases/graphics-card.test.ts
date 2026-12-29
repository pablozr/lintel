import { beforeEach, expect, it, vi } from 'vitest';
import { FakeDiarizer } from '../adapters/fake-diarizer';
import { FakeGraphicsCard } from '../adapters/fake-graphics-card';
import { FakeTranscriber } from '../adapters/fake-transcriber';
import type { MeetingsDeps } from '../ports';
import { enableGraphicsCard } from './enable-graphics-card';
import { readGraphicsCard } from './read-graphics-card';

const rtx = { name: 'RTX 3060', memoryGb: 12 };
beforeEach(() => void vi.spyOn(console, 'error').mockImplementation(() => {}));

function machine(graphicsCard: FakeGraphicsCard, { missingBytes = 0, transcribing = false } = {}) {
  return {
    graphicsCard,
    transcriber: new FakeTranscriber({ missingBytes, downloadSteps: 2, stepMs: 1 }),
    diarizer: new FakeDiarizer(),
    denoise: () => false,
    modelDownload: { current: null },
    recordings: new Map(),
    projectDirs: () => ['p'],
    files: { folders: async () => ['r'] },
    transcripts: { latest: () => (transcribing ? { state: 'rodando' } : null) },
  } as unknown as MeetingsDeps;
}

it('oferece a placa que passou no teste, com o tamanho do download, e testa uma vez só', async () => {
  const card = new FakeGraphicsCard([{ name: 'Virtual', memoryGb: 0 }, rtx]);
  const deps = machine(card);
  const [first] = await Promise.all([readGraphicsCard(deps), readGraphicsCard(deps)]);
  expect(first).toMatchObject({ state: 'oferta', name: 'RTX 3060', downloadBytes: 1_257_617_607 });
  expect(card.tests).toBe(1);
});

it.each<[string, FakeGraphicsCard, number]>([
  ['sem placa', new FakeGraphicsCard(), 0],
  ['com pouca memória', new FakeGraphicsCard([{ name: 'Integrada', memoryGb: 2 }]), 0],
  ['lenta', new FakeGraphicsCard([rtx], 900), 1],
  ['que erra a conta', new FakeGraphicsCard([rtx], new Error('não confere com a CPU')), 1],
])('não oferece a máquina %s', async (_, card, tests) => {
  expect(await readGraphicsCard(machine(card))).toMatchObject({ state: 'sem-oferta' });
  expect(card.tests).toBe(tests);
});

it.each([
  ['os modelos de voz ainda faltam', { missingBytes: 100 }],
  ['uma reunião está sendo transcrita', { transcribing: true }],
])('adia o teste enquanto %s', async (_, state) => {
  const card = new FakeGraphicsCard([rtx]);
  expect(await readGraphicsCard(machine(card, state))).toMatchObject({ state: 'sem-oferta' });
  expect(card.tests).toBe(0);
});

it('o clique liga e baixa; uma falha aparece com o motivo, e tentar de novo a esquece', async () => {
  const card = new FakeGraphicsCard([rtx]);
  const deps = machine(card);
  expect(await enableGraphicsCard(deps)).toMatchObject({ state: 'baixando' });
  await vi.waitFor(async () => expect(await readGraphicsCard(deps)).toMatchObject({ state: 'ligada' }));
  card.broken = 'A conexão caiu.';
  expect(await readGraphicsCard(deps)).toMatchObject({ state: 'falhou', error: 'A conexão caiu.' });
  expect(await enableGraphicsCard(deps)).toMatchObject({ state: 'baixando', error: null });
});
