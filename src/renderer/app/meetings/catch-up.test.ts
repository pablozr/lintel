/// <reference lib="dom" />
import { Injector, runInInjectionContext, signal } from '@angular/core';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { CatchUp, CatchUpInput, DraftLine } from '../../../shared/contracts';
import { LINTEL_API } from '../core/api';
import { Models } from '../core/models';
import { CatchUpCard, CatchUps } from './catch-up';
import { Recorder } from './recorder';

// Fora de um componente não há desenho de tela; o foco de verdade é conferido no smoke.
vi.mock('@angular/core', async (original) => ({ ...(await original<typeof import('@angular/core')>()), afterNextRender: () => undefined }));

beforeEach(() => vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined }));
afterEach(() => vi.unstubAllGlobals());

const line = (at: number, text: string, partial = ''): DraftLine => ({ id: `l${at}`, track: 'mic', at, text, partial });
const result = (until: number, ...times: (number | null)[]): CatchUp => ({ summary: 's', points: times.map((at) => ({ at, text: 'p' })), until });

function setup({ consent = true } = {}) {
  const status = (id: string) => ({ id, consentAcceptedAt: consent || accepted.includes(id) ? 'x' : null });
  const accepted: string[] = [];
  const replies: { resolve: (value: CatchUp) => void; reject: (error: Error) => void }[] = [];
  const workflow = {
    getSettings: vi.fn(async () => ({ defaultProvider: 'codex', stageProviders: { ata: 'claude' } })),
    providers: vi.fn(async () => ['claude', 'codex'].map(status)),
    acceptConsent: vi.fn(async (id: string) => (accepted.push(id), ['claude', 'codex'].map(status))),
    models: vi.fn(async () => ({ models: [{ id: null, label: 'Padrão', description: '', efforts: ['low', 'high'] }], error: null })),
    catchUp: vi.fn((_input: CatchUpInput) => new Promise<CatchUp>((resolve, reject) => replies.push({ resolve, reject }))),
    cancelCatchUp: vi.fn(async () => undefined),
  };
  const listeners = new Set<() => void>();
  const rec = {
    state: signal('gravando'),
    meeting: signal<{ id: string } | null>({ id: 'r1' }),
    projectId: signal<string | null>('p1'),
    elapsed: signal(600),
    draft: signal<DraftLine[]>([line(5, 'oi'), line(8, '', 'ainda ouvindo')]),
    onChange: (listener: () => void) => listeners.add(listener),
  };
  const changed = () => listeners.forEach((listener) => listener());
  const injector = Injector.create({
    providers: [
      { provide: LINTEL_API, useValue: { workflow } },
      { provide: Recorder, useValue: rec },
      { provide: Models, useFactory: () => new Models() },
      { provide: CatchUps, useFactory: () => new CatchUps() },
    ],
  });
  const catchUps = injector.get(CatchUps);
  const card = runInInjectionContext(injector, () => new CatchUpCard());
  const sent = (count: number) => vi.waitFor(() => expect(workflow.catchUp).toHaveBeenCalledTimes(count));
  return { catchUps, card, workflow, rec, changed, replies, sent };
}

it('só envia no clique, só as falas firmes, ao provedor da Ata e com o raciocínio mais leve', async () => {
  const { catchUps, workflow, rec, changed, sent } = setup();
  rec.draft.update((lines) => [...lines, line(20, 'mais')]);
  changed();
  // Um envio automático passaria por várias promessas antes de sair: espera de verdade.
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(workflow.catchUp).not.toHaveBeenCalled();
  void catchUps.ask();
  await sent(1);
  expect(workflow.catchUp.mock.calls[0]![0]).toEqual({
    projectId: 'p1', provider: 'claude', model: null, effort: 'low', since: null,
    lines: [{ at: 5, track: 'mic', text: 'oi' }, { at: 20, track: 'mic', text: 'mais' }],
  });
});

it('o segundo clique enquanto responde não abre outro pedido', async () => {
  const { catchUps, workflow, sent } = setup();
  void catchUps.ask();
  void catchUps.ask();
  await sent(1);
  await catchUps.ask();
  expect(workflow.catchUp).toHaveBeenCalledOnce();
});

it('sem consentimento pergunta antes, e aceitar vale para o provedor do aviso', async () => {
  const { catchUps, workflow, sent } = setup({ consent: false });
  await catchUps.ask();
  expect(workflow.catchUp).not.toHaveBeenCalled();
  expect(catchUps.consentFor()?.id).toBe('claude');
  workflow.getSettings.mockResolvedValue({ defaultProvider: 'codex', stageProviders: {} } as never);
  void catchUps.ask('claude');
  await sent(1);
  expect(workflow.acceptConsent.mock.calls).toEqual([['claude']]);
  expect(workflow.catchUp.mock.calls[0]![0].provider).toBe('claude');
});

it('parar a gravação cancela na hora, e a resposta atrasada não aparece', async () => {
  const { catchUps, workflow, rec, changed, replies, sent } = setup();
  const asking = catchUps.ask();
  await sent(1);
  rec.state.set('parando');
  changed();
  expect(workflow.cancelCatchUp).toHaveBeenCalledOnce();
  expect(catchUps.askedAt()).toBeNull();
  replies[0]!.resolve(result(5, 5));
  await asking;
  expect(catchUps.result()).toBeNull();
});

it('parar antes de o pedido sair não deixa o texto sair', async () => {
  const { catchUps, workflow, rec, changed } = setup();
  const asking = catchUps.ask();
  rec.state.set('parando');
  changed();
  await asking;
  expect(workflow.catchUp).not.toHaveBeenCalled();
});

it('parar enquanto a lista de modelos carrega também não deixa o texto sair', async () => {
  const { catchUps, workflow, rec, changed } = setup();
  let loaded = () => {};
  const list = await workflow.models();
  workflow.models.mockClear();
  workflow.models.mockReturnValue(new Promise((resolve) => (loaded = () => resolve(list))));
  void catchUps.ask();
  await vi.waitFor(() => expect(workflow.models).toHaveBeenCalledOnce());
  rec.state.set('parando');
  changed();
  loaded();
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(workflow.catchUp).not.toHaveBeenCalled();
});

it('o mesmo botão pede e cancela, e o duplo clique não cancela o que acabou de pedir', async () => {
  const now = vi.spyOn(performance, 'now').mockReturnValue(10_000);
  const { card, workflow, rec, sent } = setup();
  card['press']();
  now.mockReturnValue(10_200);
  card['press']();
  await sent(1);
  expect(workflow.cancelCatchUp).not.toHaveBeenCalled();
  now.mockReturnValue(11_000);
  card['press']();
  expect(workflow.cancelCatchUp).toHaveBeenCalledOnce();
  rec.draft.set([]);
  now.mockReturnValue(12_000);
  card['press']();
  expect(card['waiting']()).toBeNull();
  now.mockRestore();
});

it('o Enter segurado em Fechar não aciona o botão que recebe o foco', async () => {
  const { card, catchUps, workflow } = setup();
  catchUps.close();
  card['refocus']();
  card['press']();
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(workflow.catchUp).not.toHaveBeenCalled();
});

it('o resumo some no fim e não passa para a gravação seguinte', async () => {
  const { catchUps, workflow, rec, changed, replies, sent } = setup();
  const asking = catchUps.ask();
  await sent(1);
  replies[0]!.resolve(result(5, 5));
  await asking;
  expect(catchUps.result()).not.toBeNull();
  rec.meeting.set({ id: 'r2' });
  changed();
  expect(catchUps.result()).toBeNull();
  void catchUps.ask();
  await sent(2);
  expect(workflow.catchUp.mock.calls[1]![0].since).toBeNull();
});

it('pedir de novo resume tudo e separa o que veio depois, mesmo com o resumo fechado', async () => {
  const { catchUps, card, workflow, rec, replies, sent } = setup();
  let asking = catchUps.ask();
  await sent(1);
  replies[0]!.resolve(result(5, 5));
  await asking;
  expect(card['hint']()).toBe('Nada foi dito depois deste resumo.');
  expect(card['ready']()).toBe(false);
  // A outra trilha pode chegar atrasada, com um tempo anterior ao fim do resumo.
  rec.draft.update((lines) => [...lines, line(3, 'atrasada')]);
  expect(card['ready']()).toBe(true);
  rec.draft.update((lines) => [...lines, line(90, 'nova')]);
  catchUps.close();
  asking = catchUps.ask();
  await sent(2);
  expect(workflow.catchUp.mock.calls[1]![0]).toMatchObject({ since: 5, lines: { length: 3 } });
  replies[1]!.resolve(result(90, 5, 90, null));
  await asking;
  expect(card['groups']().map((g) => [g.fresh, g.points.map((p) => p.at)])).toEqual([[false, [5, null]], [true, [90]]]);
});

it('cancelar mantém o resumo anterior; a falha mostra o motivo e deixa tentar de novo', async () => {
  const { catchUps, card, rec, replies, sent } = setup();
  let asking = catchUps.ask();
  await sent(1);
  replies[0]!.resolve(result(5, 5));
  await asking;
  rec.draft.update((lines) => [...lines, line(90, 'nova')]);
  void catchUps.ask();
  await sent(2);
  catchUps.cancel();
  expect(catchUps.result()?.until).toBe(5);
  asking = catchUps.ask();
  await sent(3);
  replies[1]!.reject(new Error('O resumo foi cancelado.'));
  replies[2]!.reject(new Error('Limite atingido.'));
  await asking;
  expect(catchUps.error()).toBe('Limite atingido.');
  expect(card['ready']()).toBe(true);
});

it('a consulta aos CLIs é adiantada e feita uma vez só; a que falhou é refeita', async () => {
  const { catchUps, workflow, rec, replies, sent } = setup();
  workflow.providers.mockRejectedValueOnce(new Error('CLI preso'));
  await catchUps.prepare();
  await vi.waitFor(() => expect(workflow.providers).toHaveBeenCalledOnce());
  await new Promise((resolve) => setTimeout(resolve));
  await catchUps.prepare();
  expect(workflow.catchUp).not.toHaveBeenCalled();
  for (const count of [1, 2]) {
    const asking = catchUps.ask();
    await sent(count);
    replies[count - 1]!.resolve(result(5, 5));
    await asking;
    rec.draft.update((lines) => [...lines, line(90, 'nova')]);
  }
  expect(workflow.providers).toHaveBeenCalledTimes(2);
});

it('diz até que segundo o resumo foi e quem o fez, mesmo que outro provedor falhe depois', async () => {
  const { catchUps, card, workflow, rec, replies, sent } = setup();
  let asking = catchUps.ask();
  await sent(1);
  rec.elapsed.set(630);
  replies[0]!.resolve(result(5, 5));
  await asking;
  expect(catchUps.upTo()).toBe(600);
  workflow.getSettings.mockResolvedValue({ defaultProvider: 'codex', stageProviders: {} } as never);
  rec.draft.update((lines) => [...lines, line(620, 'nova')]);
  asking = catchUps.ask();
  await sent(2);
  replies[1]!.reject(new Error('Limite atingido.'));
  await asking;
  expect([card['author'](), card['asked'](), catchUps.upTo()]).toEqual(['Claude', 'Codex', 600]);
});

it('sem texto o botão fica desabilitado e diz por quê', () => {
  const { card, rec } = setup();
  rec.draft.set([line(1, '', 'só parcial')]);
  rec.elapsed.set(10);
  expect(card['ready']()).toBe(false);
  expect(card['hint']()).toBe('Ainda não há o que resumir.');
  rec.elapsed.set(40);
  expect(card['hint']()).toContain('nenhum texto ao vivo chegou');
});

it('parar com o aviso de dados aberto fecha o aviso, e aceitar depois não envia', async () => {
  const { catchUps, workflow, rec, changed } = setup({ consent: false });
  await catchUps.ask();
  rec.state.set('parando');
  changed();
  expect(catchUps.consentFor()).toBeNull();
  await catchUps.ask('claude');
  expect(workflow.acceptConsent).not.toHaveBeenCalled();
  expect(workflow.catchUp).not.toHaveBeenCalled();
});
