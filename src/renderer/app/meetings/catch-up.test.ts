/// <reference lib="dom" />
import { Injector, runInInjectionContext, signal } from '@angular/core';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { CatchUp, CatchUpInput, DraftLine } from '../../../shared/contracts';
import { LINTEL_API } from '../core/api';
import { Models } from '../core/models';
import { CatchUpCard, CatchUps } from './catch-up';
import { Recorder } from './recorder';

// Fora de um componente não há desenho de tela: roda na hora. O foco e as teclas de verdade são conferidos no smoke.
vi.mock('@angular/core', async (original) => ({ ...(await original<typeof import('@angular/core')>()), afterNextRender: (run: () => void) => run() }));

beforeEach(() => vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined }));
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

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
  const { catchUps, workflow, rec, sent } = setup();
  rec.draft.update((lines) => [...lines, line(20, 'mais')]);
  void catchUps.ask();
  await sent(1);
  expect(workflow.catchUp.mock.calls[0]![0]).toEqual({
    projectId: 'p1', provider: 'claude', model: null, effort: 'low', since: null,
    lines: [{ at: 5, track: 'mic', text: 'oi' }, { at: 20, track: 'mic', text: 'mais' }],
  });
});

it('meia hora de gravação não envia nada sozinha, nem antes nem depois de um resumo', async () => {
  vi.useFakeTimers();
  const { catchUps, workflow, rec, changed, replies, sent } = setup();
  const talk = async () => {
    for (let minute = 1; minute <= 30; minute++) {
      rec.elapsed.update((s) => s + 60);
      rec.draft.update((lines) => [...lines, line(rec.elapsed(), 'mais')]);
      changed();
      await catchUps.prepare();
      await vi.advanceTimersByTimeAsync(60_000);
    }
  };
  await talk();
  expect(workflow.catchUp).not.toHaveBeenCalled();
  const asking = catchUps.ask();
  await sent(1);
  replies[0]!.resolve(result(5, 5));
  await asking;
  await talk();
  expect(workflow.catchUp).toHaveBeenCalledOnce();
});

it('o resumo fica só na memória: nada no console nem no armazenamento da janela', async () => {
  const written: unknown[] = [];
  const setItem = (...args: unknown[]) => void written.push(args);
  for (const store of ['localStorage', 'sessionStorage']) vi.stubGlobal(store, { getItem: () => null, setItem });
  for (const level of ['log', 'info', 'warn', 'error', 'debug'] as const) vi.spyOn(console, level).mockImplementation(setItem);
  const { catchUps, card, rec, changed, replies, sent } = setup();
  rec.draft.set([line(5, 'SEGREDO dito')]);
  const asking = catchUps.ask();
  await sent(1);
  replies[0]!.resolve({ summary: 'SEGREDO', points: [{ at: 5, text: 'SEGREDO' }], until: 5 });
  await asking;
  expect(catchUps.result()?.summary).toBe('SEGREDO');
  card['groups']();
  rec.state.set('parando');
  changed();
  expect(catchUps.result()).toBeNull();
  expect(JSON.stringify(written)).not.toContain('SEGREDO');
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

it('o mesmo botão pede e cancela na hora, e o duplo clique em Cancelar não envia de novo', async () => {
  const { card, workflow, sent } = setup();
  card['press'](1);
  await sent(1);
  card['press'](2);
  expect(workflow.cancelCatchUp).toHaveBeenCalledOnce();
  card['press'](2);
  expect(card['waiting']()).toBeNull();
  card['press'](1);
  await sent(2);
});

it('o botão desabilitado não envia, porque aria-disabled não impede o clique', async () => {
  const { card, catchUps, workflow, replies, sent } = setup();
  card['press'](1);
  await sent(1);
  replies[0]!.resolve(result(5, 5));
  await vi.waitFor(() => expect(catchUps.result()).not.toBeNull());
  expect(card['ready']()).toBe(false);
  card['press'](1);
  expect(card['waiting']()).toBeNull();
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(workflow.catchUp).toHaveBeenCalledOnce();
});

it('a tecla segurada não aciona o botão que recebe o foco, demore quanto demorar', () => {
  const { card } = setup();
  const [close, main] = ['Fechar', 'O que perdi?'];
  /** Se o navegador ainda acionaria o botão. */
  const acts = (type: 'holdKey' | 'releaseKey', key: string, target: string, repeat = false) => {
    const preventDefault = vi.fn();
    card[type]({ key, target, repeat, preventDefault } as unknown as KeyboardEvent);
    return !preventDefault.mock.calls.length;
  };
  expect(acts('holdKey', 'Enter', close)).toBe(true);
  expect(acts('holdKey', 'Enter', main, true)).toBe(false);
  expect(acts('holdKey', 'Enter', main)).toBe(true);
  // Espaço: apertado e solto no mesmo botão vale, mesmo segurado; solto em outro, não.
  expect(acts('holdKey', ' ', close)).toBe(true);
  expect(acts('holdKey', ' ', close, true)).toBe(false);
  expect(acts('releaseKey', ' ', close)).toBe(true);
  expect(acts('holdKey', ' ', close)).toBe(true);
  expect(acts('releaseKey', ' ', main)).toBe(false);
  expect(acts('releaseKey', ' ', main)).toBe(false);
  expect(acts('holdKey', 'Tab', main, true)).toBe(true);
});

it('ao fechar, o foco vai para o botão que fica', () => {
  const { card } = setup();
  const focus = vi.fn();
  Object.assign(card, { main: () => ({ nativeElement: { focus } }) });
  card['refocus']();
  expect(focus).toHaveBeenCalledOnce();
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

/** Um pedido em curso e uma fala nova depois dele: quando a resposta chegar, o botão volta a poder pedir. */
async function waitingWithNews() {
  let now = 1000;
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  const app = setup();
  app.card['press'](1);
  await app.sent(1);
  app.rec.draft.update((lines) => [...lines, line(610, 'nova')]);
  const settle = async (reply: () => void) => {
    reply();
    await vi.waitFor(() => expect(app.catchUps.askedAt()).toBeNull());
    await new Promise((resolve) => setTimeout(resolve));
  };
  const asked = async () => {
    await new Promise((resolve) => setTimeout(resolve, 20));
    return app.workflow.catchUp.mock.calls.length;
  };
  return { ...app, settle, asked, wait: (ms: number) => (now += ms) };
}

it.each(['a resposta', 'a falha'])('o clique em Cancelar que chega junto com %s não vira outro pedido', async (what) => {
  const { card, replies, settle, asked, wait } = await waitingWithNews();
  await settle(() => (what === 'a resposta' ? replies[0]!.resolve(result(5, 5)) : replies[0]!.reject(new Error('Limite atingido.'))));
  expect(card['ready']()).toBe(true);
  wait(150);
  card['press'](1);
  expect(await asked()).toBe(1);
  // Passado o instante em que a pessoa ainda mirava "Cancelar", o pedido sai.
  wait(400);
  card['press'](1);
  expect(await asked()).toBe(2);
});

it('o aperto que começou em Cancelar, solto depois da resposta, não vira pedido', async () => {
  const { card, replies, settle, asked, wait } = await waitingWithNews();
  card['startPress']();
  await settle(() => replies[0]!.resolve(result(5, 5)));
  wait(5000);
  card['press'](1);
  expect(await asked()).toBe(1);
  card['startPress']();
  card['press'](1);
  expect(await asked()).toBe(2);
});

it('o Espaço ou o Enter apertado em Cancelar também conta como cancelar', async () => {
  for (const key of [' ', 'Enter']) {
    const { card, replies, settle, asked, wait } = await waitingWithNews();
    const down = (repeat: boolean) => card['holdKey']({ key, repeat, target: 'main', preventDefault: () => undefined } as unknown as KeyboardEvent);
    down(false);
    await settle(() => replies[0]!.resolve(result(5, 5)));
    wait(5000);
    down(true);
    card['press'](0);
    expect(await asked()).toBe(1);
  }
});

it('depois de a pessoa cancelar, pedir de novo não espera', async () => {
  const { card, workflow, asked } = await waitingWithNews();
  card['startPress']();
  card['press'](1);
  expect(workflow.cancelCatchUp).toHaveBeenCalledOnce();
  card['startPress']();
  card['press'](1);
  expect(await asked()).toBe(2);
});
