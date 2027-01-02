import { parseTemplate, TmplAstRecursiveVisitor, tmplAstVisitAll, type TmplAstElement } from '@angular/compiler';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ChangeDetectorRef, ElementRef, Injector, runInInjectionContext, signal } from '@angular/core';
import type { Watch } from '@angular/core/primitives/signals';
import { afterEach, expect, it, vi } from 'vitest';
import type { LineDraft } from '../../../shared/contracts';
import { LINTEL_API } from '../core/api';
import { Appearance } from '../core/appearance';
import { Confirm } from '../core/confirm';
import { Workspace } from '../core/workspace';
import { LineDrafts } from './line-drafts';
import { MeetingNav } from './meeting-nav';
import { TranscriptView } from './transcript-view';

const pending = vi.hoisted(() => new Set<{ run(): void }>());
const afterPaint = vi.hoisted(() => [] as (() => void)[]);
vi.mock('@angular/core', async (original) => {
  const signals = await import('@angular/core/primitives/signals');
  return {
    ...await original<typeof import('@angular/core')>(),
    afterNextRender: (run: () => void) => afterPaint.push(run),
    effect: (run: (cleanup: (fn: () => void) => void) => void) =>
      signals.createWatch((cleanup) => run(cleanup), (dirty: Watch) => pending.add(dirty), true).notify(),
  };
});

async function settle(): Promise<void> {
  for (let i = 0; i < 20; i++) {
    const due = [...pending];
    pending.clear();
    due.forEach((watch) => watch.run());
    await Promise.resolve();
  }
}

afterEach(() => void vi.unstubAllGlobals());

function setup({ nav = new MeetingNav(), turns = 0, real = false, host = {} as object, stored = new Map<string, LineDraft>(), play = vi.fn(async () => {}), detectChanges = () => {} } = {}) {
  const pause = vi.fn();
  const listeners = new Map<string, () => void>();
  let src = '';
  const audio = {
    get src() { return src; },
    // Trocar o src recarrega o elemento, e a recarga volta a velocidade ao padrão (spec HTML, media element load algorithm).
    set src(next: string) {
      src = next;
      Object.assign(this, { error: null, currentTime: 0, playbackRate: 1 });
    },
    playbackRate: 1,
    paused: true,
    error: null as object | null,
    currentTime: 0,
    play,
    pause,
    load: vi.fn(),
    removeAttribute: vi.fn(),
    addEventListener: (name: string, run: () => void) => void listeners.set(name, run),
  };
  vi.stubGlobal('Audio', function (src: string) { return Object.assign(audio, { src }); });
  const fire = (name: string) => listeners.get(name)!();
  const frames = new Map<number, () => void>();
  let frameId = 0;
  vi.stubGlobal('requestAnimationFrame', (run: () => void) => (frames.set(++frameId, run), frameId));
  vi.stubGlobal('cancelAnimationFrame', (id: number) => void frames.delete(id));
  const frame = () => {
    const due = [...frames.values()];
    frames.clear();
    due.forEach((run) => run());
    return due.length;
  };
  const requests: { arrive: () => void; fail: (message: string) => void }[] = [];
  const setUnsaved = vi.fn(async (_: boolean) => {});
  const summary = vi.fn((): Promise<unknown> => new Promise((resolve, reject) =>
      requests.push({ arrive: () => resolve({ audio: ['a'], durationSec: 60 }), fail: (message) => reject(new Error(message)) })));
  // O disco do main: sobrevive à tela, como numa queda.
  const drafts = { list: vi.fn(async () => [...stored.values()]), keep: vi.fn(async (d: LineDraft) => void stored.set(d.id, d)), drop: vi.fn(async (id: string) => void stored.delete(id)) };
  const api = { drafts, app: { setUnsaved }, meetings: {
    summary,
    transcript: async () => ({ lines: Array.from({ length: turns }, (_, i) => ({ index: i, speaker: `s${i % 2}`, startMs: i * 1000, endMs: i * 1000 + 900, text: 'oi' })), notes: [], speakers: [{ id: 'me', label: 'Eu', name: null, suggestion: null, nameable: true }] }),
    waveform: async () => [],
  } };
  const project = { id: 'A', stages: [] };
  const withProject = { ...api, projects: { open: async () => project } };
  let ws: unknown = { run: (action: () => Promise<void>) => action(), error: signal(null) };
  if (real) {
    const workspace = runInInjectionContext(Injector.create({ providers: [{ provide: LINTEL_API, useValue: withProject }] }), () => new Workspace());
    workspace.projects.set([project] as never);
    workspace.view.set({ kind: 'projeto', id: 'A', stage: 'requisitos' });
    ws = workspace;
  }
  const confirm = new Confirm();
  const lineDrafts = runInInjectionContext(Injector.create({ providers: [{ provide: LINTEL_API, useValue: api }] }), () => new LineDrafts());
  const injector = Injector.create({ providers: [
    { provide: LINTEL_API, useValue: withProject },
    { provide: Workspace, useValue: ws },
    { provide: MeetingNav, useValue: nav },
    { provide: Confirm, useValue: confirm },
    { provide: LineDrafts, useValue: lineDrafts },
    { provide: Appearance, useValue: { reducedMotion: signal(false) } },
    { provide: ChangeDetectorRef, useValue: { detectChanges } },
    { provide: ElementRef, useValue: { nativeElement: host } },
  ] });
  const view = runInInjectionContext(injector, () => new TranscriptView());
  const active = signal(true);
  Object.assign(view, { active });
  const nameRows = () => (view as unknown as { nameRows: () => unknown }).nameRows();
  return { lineDrafts, drafts, stored, view, audio, summary, fire, nav, confirm, frame, frames, injector, setUnsaved, active, play, pause, nameRows, ws: ws as Workspace, requests, arrive: () => requests.at(-1)!.arrive(), fail: (message: string) => requests.at(-1)!.fail(message) };
}

it('o trecho citado toca, e para quando a transcrição sai da vista', async () => {
  const { nav, active, play, pause, arrive } = setup();
  nav.open('A', 'm', 5);
  await settle();
  arrive();
  await settle();
  expect(play).toHaveBeenCalledTimes(1);
  active.set(false);
  await settle();
  expect(pause).toHaveBeenCalled();
});

it('a leitura que termina com a transcrição já fora da vista não começa a tocar', async () => {
  const { nav, active, play, arrive } = setup();
  nav.open('A', 'm', 5);
  await settle();
  active.set(false);
  await settle();
  arrive();
  await settle();
  expect(play).not.toHaveBeenCalled();
});

it('só para ler, a transcrição não pede o nome de quem falou', async () => {
  const { view, nav, nameRows, arrive } = setup();
  nav.open('A', 'm', 5);
  await settle();
  arrive();
  await settle();
  expect(nameRows()).not.toBeNull();
  Object.assign(view, { readOnly: signal(true) });
  nav.open('A', 'n', 5);
  await settle();
  arrive();
  await settle();
  expect(nameRows()).toBeNull();
});

it('a falha de leitura fica na própria transcrição, mesmo com o projeto relido, e tenta de novo', async () => {
  const focus = vi.fn();
  const { view, nav, ws, arrive, fail } = setup({ real: true, host: { querySelector: () => ({ focus }) } });
  nav.open('A', 'm');
  await settle();
  fail('sem permissão');
  await settle();
  await ws.refresh('A');
  expect([view['failure'](), ws.error(), view['data']()]).toEqual(['sem permissão', null, null]);
  view['retry']();
  expect(focus).toHaveBeenCalled();
  await settle();
  arrive();
  await settle();
  expect([view['failure'](), view['data']()?.key !== undefined]).toEqual([null, true]);
});

it('corrigindo uma fala, a falha ao abrir outra reunião deixa tentar de novo', async () => {
  const { view, nav, confirm, arrive, fail } = setup({ real: true });
  nav.open('A', 'm');
  await settle();
  arrive();
  await settle();
  view['editing'].set({ index: 0 } as never);
  expect(view['retryBlocked']()).toBe(true);
  nav.open('A', 'n');
  confirm.answer(true);
  await settle();
  fail('EBUSY');
  await settle();
  expect([view['failure'](), view['data'](), view['retryBlocked']()]).toEqual(['EBUSY', null, false]);
});

it('resposta atrasada de um pedido não mostra nem apaga a falha de outro', async () => {
  const { view, nav, requests } = setup({ real: true });
  nav.open('A', 'm');
  await settle();
  nav.open('A', 'n');
  await settle();
  requests[0]!.fail('velha');
  await settle();
  expect(view['failure']()).toBeNull();
  requests[1]!.fail('nova');
  await settle();
  nav.open('A', 'o');
  expect(view['failure']()).toBeNull();
  await settle();
  requests[2]!.fail('da terceira');
  await settle();
  requests[1]!.arrive();
  await settle();
  expect(view['failure']()).toBe('da terceira');
});

it('nenhuma fala fica escondida do leitor de tela: os turnos adiados ao abrir acabam todos desenhados', async () => {
  const { view, nav, frame, arrive } = setup({ turns: 250 });
  for (const meeting of ['m', 'n']) {
    nav.open('A', meeting);
    await settle();
    arrive();
    await settle();
    expect([view['items']().length, view['drawn']()]).toEqual([250, 0]);
    frame();
    expect(view['drawn']()).toBe(0);
    frame();
    expect(view['drawn']()).toBe(100);
    while (frame());
    expect(view['drawn']()).toBe(Infinity);
  }
});

it('enquanto a pessoa rola, os lotes esperam; parada a rolagem, terminam', async () => {
  const box = { scrollTop: 0, scrollHeight: 9000, clientHeight: 700, parentElement: null, getBoundingClientRect: () => ({ top: 0 }) };
  const { view, nav, frame, arrive } = setup({ turns: 250, host: { parentElement: box, querySelectorAll: () => [] } });
  vi.stubGlobal('getComputedStyle', () => ({ overflowY: 'auto' }));
  nav.open('A', 'm');
  await settle();
  arrive();
  await settle();
  frame();
  frame();
  expect(view['drawn']()).toBe(100);
  for (let i = 0; i < 30; i++) {
    box.scrollTop += 20;
    frame();
  }
  expect([view['drawn'](), box.scrollTop]).toEqual([100, 600]);
  while (frame());
  expect(view['drawn']()).toBe(Infinity);
});

it.each([1, 4])('salvar uma fala com %s quadro(s) desenhado(s) não recomeça os lotes nem devolve a regra', async (drawnFrames) => {
  const { view, nav, frame, injector, arrive } = setup({ turns: 250 });
  nav.open('A', 'm');
  await settle();
  arrive();
  await settle();
  for (let i = 0; i <= drawnFrames; i++) frame();
  const before = view['drawn']();
  expect(before).toBe(drawnFrames === 1 ? 100 : Infinity);
  const { lines, notes, speakers } = view['data']()!;
  Object.assign(injector.get(LINTEL_API).meetings, { correctLine: async () => structuredClone({ lines: [{ ...lines[0]!, text: 'nova' }, ...lines.slice(1)], notes, speakers }) });
  Object.assign(view['ws'], { refresh: async () => {} });
  view['openEditor'](0);
  view['editLine']({ text: 'nova' });
  view['saveLine']();
  await settle();
  expect([view['data']()?.lines[0]?.text, view['editing'](), view['drawn']()]).toEqual(['nova', null, before]);
  while (frame());
  expect(view['drawn']()).toBe(Infinity);
});

it('a transcrição que chega com a reunião já aberta e vazia também entra em lotes', async () => {
  const { view, nav, frame, injector, arrive } = setup();
  nav.open('A', 'm');
  await settle();
  arrive();
  await settle();
  while (frame());
  expect([view['items']().length, view['drawn']()]).toEqual([0, Infinity]);
  const lines = Array.from({ length: 250 }, (_, i) => ({ speaker: `s${i % 2}`, start: i, end: i + 1, text: 'oi', words: [] }));
  Object.assign(injector.get(LINTEL_API).meetings, { transcript: async () => ({ lines, notes: [], speakers: [] }) });
  nav.touched('A', 'm');
  await hear({ arrive } as never);
  expect([view['items']().length, view['drawn']()]).toEqual([250, 0]);
  frame();
  frame();
  expect(view['drawn']()).toBe(100);
  while (frame());
  expect(view['drawn']()).toBe(Infinity);
});

it('o lote que muda a altura do que está acima devolve o turno lido ao lugar, e a edição por desenhar não conta', async () => {
  const box = { scrollTop: 500, scrollHeight: 9000, clientHeight: 700, parentElement: null, getBoundingClientRect: () => ({ top: 0 }) };
  // A altura só muda na tela quando o Angular desenha: a edição empurra 40 px, e cada lote, 30.
  let edit = 0;
  let screen = 0;
  const turn = { getBoundingClientRect: () => ({ top: screen, bottom: screen + 50 }) };
  const mounted = setup({
    turns: 250,
    host: { parentElement: box, querySelectorAll: () => [turn] },
    detectChanges: () => void (screen = edit + Math.min(mounted.view['drawn'](), 300) * 0.3),
  });
  vi.stubGlobal('getComputedStyle', () => ({ overflowY: 'auto' }));
  mounted.nav.open('A', 'm');
  await hear(mounted);
  mounted.frame();
  edit = 40;
  mounted.frame();
  expect([mounted.view['drawn'](), box.scrollTop]).toEqual([100, 530]);
  mounted.frame();
  expect([mounted.view['drawn'](), box.scrollTop]).toEqual([200, 560]);
});

it('sair da reunião antes do primeiro quadro cancela os lotes dela', async () => {
  const mounted = setup({ turns: 250 });
  mounted.nav.open('A', 'm');
  await hear(mounted);
  expect(mounted.frames.size).toBe(1);
  mounted.nav.close();
  await settle();
  expect(mounted.frames.size).toBe(0);
});

/** O atributo de um elemento do template, avaliado com os valores dados. */
function bound(match: (element: TmplAstElement) => boolean, name: string, scope: Record<string, unknown>): unknown {
  const source = readFileSync(join(import.meta.dirname, 'transcript-view.ts'), 'utf8');
  const html = /template: `([\s\S]*?)`,\r?\n/.exec(source)![1]!;
  let found: string | undefined;
  class Find extends TmplAstRecursiveVisitor {
    override visitElement(element: TmplAstElement): void {
      if (match(element)) found = (element.inputs.find((i) => i.name === name)?.value as { source?: string } | undefined)?.source;
      super.visitElement(element);
    }
  }
  tmplAstVisitAll(new Find(), parseTemplate(html, 'transcript-view.html').nodes);
  return found && (new Function(...Object.keys(scope), `return ${found}`) as (...args: unknown[]) => unknown)(...Object.values(scope));
}

it('só os turnos depois do lote já desenhado ficam adiados', () => {
  const late = (index: number, drawn: number) =>
    bound((e) => e.attributes.some((a) => a.name === 'class' && a.value === 'turno'), 'adiado', { $index: index, drawn: () => drawn });
  expect([late(0, 0), late(99, 100), late(100, 100), late(100, Infinity)]).toEqual([true, false, true, false]);
});

it('o lápis fica desabilitado enquanto uma correção é gravada', () => {
  const disabled = (saving: boolean) =>
    bound((e) => e.attributes.some((a) => a.value === 'line-edit'), 'disabled', { saving: () => saving });
  expect([disabled(true), disabled(false)]).toEqual([true, false]);
});

async function hear(mounted: ReturnType<typeof setup>): Promise<void> {
  await settle();
  mounted.arrive();
  await settle();
}

it('o trecho já ouvido não toca de novo quando outra transcrição monta; clicar de novo toca', async () => {
  const nav = new MeetingNav();
  const first = setup({ nav });
  nav.open('A', 'm', 5);
  await hear(first);
  first.active.set(false);
  const second = setup({ nav });
  await hear(second);
  expect([first.play.mock.calls.length, second.play.mock.calls.length, second.view['cited']()]).toEqual([1, 0, null]);
  nav.open('A', 'm', 5);
  await settle();
  expect(second.play).toHaveBeenCalledTimes(1);
});

it.each([
  ['fora da vista', false, async () => {}],
  ['com o play recusado', true, async () => Promise.reject(Object.assign(new Error('x'), { name: 'AbortError' }))],
])('o trecho que não tocou (%s) ainda toca na próxima transcrição', async (_, visible, refused) => {
  const nav = new MeetingNav();
  const first = setup({ nav, play: vi.fn(refused) });
  nav.open('A', 'm', 5);
  await settle();
  first.active.set(visible);
  await hear(first);
  first.active.set(false);
  const second = setup({ nav });
  await hear(second);
  expect(second.play).toHaveBeenCalledTimes(1);
});

it('pedir para tocar mostra carregando, e só o som começado vira tocando', async () => {
  const mounted = setup();
  const { view, nav, fire, audio, frame } = mounted;
  const state = () => [view['playing'](), view['loading'](), view['slow']()];
  nav.open('A', 'm', 5);
  await hear(mounted);
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  try {
    fire('play');
    fire('waiting');
    await settle();
    expect(state()).toEqual([true, true, false]);
    vi.advanceTimersByTime(400);
    expect(state()).toEqual([true, true, true]);
    // Os dados chegaram, mas a saída de áudio ainda não abriu: o tempo está parado.
    fire('playing');
    frame();
    await settle();
    expect(state()).toEqual([true, true, true]);
    audio.currentTime += 0.02;
    frame();
    await settle();
    expect(state()).toEqual([true, false, false]);
    // Os dados acabam no meio, e a pessoa pausa antes de voltarem.
    fire('waiting');
    await settle();
    vi.advanceTimersByTime(400);
    expect(state()).toEqual([true, true, true]);
    fire('pause');
    await settle();
    expect([view['playing'](), view['slow']()]).toEqual([false, false]);
  } finally {
    vi.useRealTimers();
  }
});

const AUDIO_FAILED = 'Não deu para tocar o áudio desta reunião.';

/** O áudio falha como no Chromium: o elemento guarda o erro e não se pausa sozinho. */
async function failing(at = 5) {
  const mounted = setup();
  const { nav, fire, audio, ws, pause } = mounted;
  pause.mockImplementation(() => void (audio.paused = true));
  nav.open('A', 'm', at);
  await hear(mounted);
  /** O que a tela mostrou em cada pintura: um alerta igual ao que já está nela não é lido de novo. */
  const painted: (string | null)[] = [];
  const paint = () => {
    painted.push(ws.error());
    afterPaint.splice(0).forEach((run) => run());
    painted.push(ws.error());
  };
  const fail = async () => {
    fire('play');
    audio.paused = false;
    audio.error = { code: 4 };
    fire('error');
    await settle();
  };
  return { ...mounted, painted, paint, fail };
}

it('o áudio que falha avisa e solta o botão; tocar de novo pede o arquivo por outra URL, do mesmo ponto', async () => {
  const { view, fire, audio, ws, paint, fail } = await failing();
  await fail();
  paint();
  expect([view['playing'](), ws.error()]).toEqual([false, AUDIO_FAILED]);
  // Reler o projeto apaga o aviso do app; a faixa continua dizendo que o áudio falhou.
  ws.error.set(null);
  expect(view['broken']()).toBe(true);

  const failed = audio.src;
  view['toggle']();
  expect(audio.src).not.toBe(failed);
  expect(new URL(audio.src).pathname).toBe(new URL(failed).pathname);
  expect(audio.currentTime).toBe(5);
  fire('play');
  expect(view['broken']()).toBe(false);
});

it('a falha no meio mantém a posição e a velocidade ao tocar de novo', async () => {
  const { view, fire, audio, fail } = await failing();
  view['nextRate']();
  view['nextRate']();
  fire('play');
  fire('playing');
  audio.currentTime = 21.5;
  fire('timeupdate');
  await fail();
  view['toggle']();
  expect([audio.currentTime, audio.playbackRate, view['rateLabel']()]).toEqual([21.5, 1.5, '1,5×']);
});

it('cada falha seguida avisa de novo, mesmo que venha antes de a tela redesenhar', async () => {
  const { view, ws, painted, paint, fail } = await failing();
  await fail();
  paint();
  view['toggle']();
  expect(ws.error()).toBeNull();
  await fail();
  paint();
  expect(painted).toEqual([null, AUDIO_FAILED, null, AUDIO_FAILED]);

  // Quem já tocou de novo antes da pintura não recebe o aviso da falha passada.
  view['toggle']();
  await fail();
  view['toggle']();
  paint();
  expect(ws.error()).toBeNull();
});

it('tocar de novo não apaga um erro que não é do áudio', async () => {
  const { view, ws, paint, fail } = await failing();
  await fail();
  paint();
  ws.error.set('Não deu para salvar.');
  view['toggle']();
  expect(ws.error()).toBe('Não deu para salvar.');
});

it('reabrir a reunião pede o áudio por outra URL: o Chromium guardaria a falha da anterior', async () => {
  const mounted = await failing();
  const { nav, audio, fail } = mounted;
  await fail();
  const failed = audio.src;
  nav.close();
  await settle();
  nav.open('A', 'm');
  await hear(mounted);
  expect(audio.src).not.toBe(failed);
  expect(new URL(audio.src).pathname).toBe(new URL(failed).pathname);
});

it('a falha que já não é da reunião aberta não avisa', async () => {
  const { nav, ws, paint, fail } = await failing();
  await fail();
  nav.close();
  await settle();
  paint();
  expect(ws.error()).toBeNull();
});

it('uma segunda falha sem novo pedido também tira o aviso antes de repetir', async () => {
  const { painted, paint, fail } = await failing();
  await fail();
  paint();
  await fail();
  paint();
  expect(painted).toEqual([null, AUDIO_FAILED, null, AUDIO_FAILED]);
});

it('no fim do áudio, o botão volta a Tocar', async () => {
  const { view, fire } = await failing();
  fire('play');
  expect(view['playing']()).toBe(true);
  fire('ended');
  expect(view['playing']()).toBe(false);
});

it.each([
  ['a trilha sumiu', async () => ({ audio: [] }), true],
  ['a pasta sumiu', async () => Promise.reject(new Error('Reunião não encontrada')), true],
  ['o áudio está lá, só lento', async () => ({ audio: ['mic'] }), false],
])('esperando dados no meio, confere se o áudio ainda existe: %s', async (_case, answer, again) => {
  const { view, fire, audio, summary, play } = await failing();
  fire('play');
  fire('playing');
  audio.currentTime = 21.5;
  fire('timeupdate');
  const { src } = audio;
  const plays = play.mock.calls.length;
  summary.mockImplementation(answer);
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  try {
    fire('waiting');
    await settle();
    vi.advanceTimersByTime(400);
    await settle();
  } finally {
    vi.useRealTimers();
  }
  // Com outra URL, o pedido começa do zero, e aí o Chromium desiste na primeira falha em vez de insistir.
  expect([audio.src !== src, play.mock.calls.length - plays]).toEqual(again ? [true, 1] : [false, 0]);
  expect([audio.currentTime, view['time']()]).toEqual([21.5, 21.5]);
});

/** Espera dados por 400 ms, com a resposta sobre a trilha ainda por vir; `meanwhile` age antes dela. */
async function missingLate(meanwhile: (mounted: Awaited<ReturnType<typeof failing>>) => void) {
  const mounted = await failing();
  const { fire, audio, summary, play } = mounted;
  fire('play');
  fire('playing');
  audio.currentTime = 21.5;
  fire('timeupdate');
  let gone!: () => void;
  summary.mockImplementationOnce(() => new Promise((resolve) => (gone = () => resolve({ audio: [] }))));
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  try {
    fire('waiting');
    await settle();
    vi.advanceTimersByTime(400);
    await settle();
  } finally {
    vi.useRealTimers();
  }
  meanwhile(mounted);
  await settle();
  const before = { src: audio.src, plays: play.mock.calls.length };
  gone();
  await settle();
  return { ...mounted, asked: audio.src !== before.src, played: play.mock.calls.length - before.plays };
}

it.each<[string, Parameters<typeof missingLate>[0]]>([
  ['quem ouvia pausou', ({ fire }) => fire('pause')],
  ['a reunião fechou', ({ nav }) => nav.close()],
  ['o áudio falhou sozinho', ({ fire, audio }) => { audio.error = { code: 2 }; fire('error'); }],
])('a resposta que chega tarde não volta a tocar: %s', async (_case, meanwhile) => {
  const { asked, played } = await missingLate(meanwhile);
  expect([asked, played]).toEqual([false, 0]);
});

it('pedir de novo respeita o ponto e a velocidade escolhidos durante a consulta', async () => {
  const { asked, played, audio } = await missingLate(({ view }) => {
    view['seek'](40);
    view['nextRate']();
    view['nextRate']();
  });
  expect([asked, played, audio.currentTime, audio.playbackRate]).toEqual([true, 1, 40, 1.5]);
});

it('o valor da posição sempre diz o tempo, e o estado junto', async () => {
  const { view, fail } = await failing(45);
  expect(view['position']()).toBe('00:45');
  view['slow'].set(true);
  expect(view['position']()).toBe('00:45, carregando o áudio');
  view['slow'].set(false);
  await fail();
  view['seek'](40);
  expect(view['position']()).toBe('00:40, o áudio falhou');
  const source = readFileSync(join(import.meta.dirname, 'transcript-view.ts'), 'utf8');
  expect(source).toContain('[attr.aria-valuetext]="position()"');
});

it('o carregamento tem uma região de status que já está na página antes do texto, e sem o relógio', () => {
  const source = readFileSync(join(import.meta.dirname, 'transcript-view.ts'), 'utf8');
  const track = source.slice(source.indexOf('<div class="faixa">'), source.indexOf('sem-audio'));
  expect(track).toMatch(/\n {10}<span class="so-leitor" role="status" data-testid="transcript-announce">\{\{ slow\(\) \? 'Carregando o áudio' : '' \}\}<\/span>/);
  expect(track).not.toContain('@if');
});

const edits: [string, (view: TranscriptView) => void][] = [
  ['uma fala em correção', (view) => view['editing'].set({ index: 0, text: 'corrigida', speaker: 'me' } as never)],
  ['uma troca de palavra digitada', (view) => {
    view['openReplace']({ term: '', replacement: '', skip: null });
    view['replaceTyped'].set(true);
  }],
  ['um nome digitado', (view) => view['setDraft']('me' as never, 'Ana')],
];

it.each(edits)('com %s, abrir outra reunião ou voltar pergunta antes, e cancelar não perde nada', async (_, edit) => {
  const mounted = setup();
  const { view, nav, confirm } = mounted;
  nav.open('A', 'm');
  await hear(mounted);
  edit(view);
  const reading = nav.reading();
  for (const leave of [() => nav.open('A', 'n'), () => nav.open('B', 'm'), () => nav.close()]) {
    leave();
    expect(confirm.question()?.action).toBe('Descartar');
    confirm.answer(false);
    await settle();
    expect([nav.reading() === reading, view['unsaved']()]).toEqual([true, true]);
  }
  nav.open('A', 'n');
  confirm.answer(true);
  await hear(mounted);
  expect([nav.reading()?.meetingId, view['unsaved'](), confirm.question()]).toEqual(['n', false, null]);
});

it('outro trecho da mesma reunião, ou nada digitado, abre sem perguntar', async () => {
  const mounted = setup();
  const { view, nav, confirm } = mounted;
  nav.open('A', 'm');
  await hear(mounted);
  view['editing'].set({ index: 0, text: 'x', speaker: 'me' } as never);
  nav.open('A', 'm', 5);
  expect([confirm.question(), nav.reading()?.at]).toEqual([null, 5]);
  view['editing'].set(null);
  nav.open('A', 'n');
  expect([confirm.question(), nav.reading()?.meetingId]).toEqual([null, 'n']);
});

it('com a transcrição fora da tela, ninguém mais pergunta por ela', async () => {
  const mounted = setup();
  const { view, nav, confirm, injector } = mounted;
  nav.open('A', 'm');
  await hear(mounted);
  view['editing'].set({ index: 0, text: 'x', speaker: 'me' } as never);
  injector.destroy();
  nav.close();
  expect([confirm.question(), nav.reading()]).toEqual([null, null]);
});

it('trocando rápido A, B e A, só a resposta do último pedido aparece', async () => {
  const { view, nav, requests } = setup({ real: true });
  for (const id of ['m', 'n', 'm']) {
    nav.open('A', id);
    await settle();
  }
  requests[2]!.arrive();
  await settle();
  const shown = view['data']();
  requests[1]!.arrive();
  requests[0]!.arrive();
  await settle();
  expect(shown?.key).toContain('m');
  expect(view['data']()).toBe(shown);
});

it('nomes que terminam de salvar depois da troca não apagam a reunião aberta', async () => {
  const { view, nav, injector, confirm, arrive } = setup();
  let saved!: (transcript: object) => void;
  Object.assign(injector.get(LINTEL_API).meetings, { nameSpeakers: () => new Promise((resolve) => (saved = resolve)) });
  nav.open('A', 'm');
  await settle();
  arrive();
  await settle();
  view['saveNames']();
  nav.open('A', 'n');
  confirm.answer(true);
  await settle();
  arrive();
  await settle();
  saved({ lines: [], notes: [], speakers: [] });
  await settle();
  expect(view['data']()?.key).toContain('n');
});

it('quando a lista muda a reunião aberta, ela é lida de novo sem perder o que se edita', async () => {
  const { view, nav, requests, arrive } = setup({ real: true });
  nav.open('A', 'm');
  await settle();
  arrive();
  await settle();
  nav.touched('A', 'n');
  expect(requests).toHaveLength(1);
  const before = view['data']();
  nav.touched('A', 'm');
  arrive();
  await settle();
  expect(requests).toHaveLength(2);
  expect(view['data']()).not.toBe(before);
  view['editing'].set({ index: 0 } as never);
  const editing = view['data']();
  nav.touched('A', 'm');
  arrive();
  await settle();
  expect([view['data'](), view['editing']() !== null]).toEqual([editing, true]);
});

const me = (name: string | null = null) => ({ id: 'me', label: name ?? 'Eu', name, suggestion: null, nameable: true });
const said = (text: string) => ({ start: 0, end: 5, speaker: 'me', text, words: [] });

/** Disco falso: cada leitura fotografa o disco no pedido e só chega quando o teste solta. */
function disk(stored?: Map<string, LineDraft>) {
  const mounted = setup({ stored });
  const { view, nav, ws, injector } = mounted;
  const now = { audio: ['mic'], lines: [said('velha')], speakers: [me()] };
  const reads: { arrive: () => void; fail: (message: string) => void }[] = [];
  const saved = async () => structuredClone({ lines: now.lines, notes: [], speakers: now.speakers });
  Object.assign(injector.get(LINTEL_API).meetings, {
    summary: (_: string, id: string) => {
      const audio = [...now.audio];
      return new Promise((resolve, reject) =>
        reads.push({ arrive: () => resolve({ id, audio, durationSec: 60 }), fail: (message) => reject(new Error(message)) }));
    },
    transcript: saved,
    correctLine: saved,
    nameSpeakers: saved,
  });
  Object.assign(ws, { refresh: async () => {} });
  vi.stubGlobal('requestAnimationFrame', vi.fn());
  const last = async () => {
    reads.at(-1)!.arrive();
    await settle();
  };
  const open = async (id: string, project = 'A') => {
    nav.open(project, id);
    await settle();
    await last();
  };
  const correct = () => {
    view['openEditor'](0);
    view['editing'].update((e) => ({ ...e!, text: 'nova' }));
  };
  return { ...mounted, now, reads, last, open, correct };
}

it.each(['cancelar', 'salvar'])('áudio apagado durante a correção de uma fala: ao %s, o player some', async (end) => {
  const { view, nav, now, last, open, correct } = disk();
  await open('m');
  correct();
  now.audio = [];
  nav.touched('A', 'm');
  await last();
  expect(view['editing']()?.text).toBe('nova');
  if (end === 'salvar') {
    now.lines = [said('nova')];
    view['saveLine']();
  } else view['closeEditor']();
  await settle();
  await last();
  expect([view['editing'](), view['hasAudio']()]).toEqual([null, false]);
});

it('a releitura pedida antes de salvar, e que chega depois, não volta o texto nem o nome antigo', async () => {
  const { view, nav, now, last, open, correct } = disk();
  await open('m');
  correct();
  nav.touched('A', 'm');
  await settle();
  now.lines = [said('nova')];
  view['saveLine']();
  await settle();
  await last();
  expect.soft(view['data']()?.lines[0]?.text).toBe('nova');

  view['setDraft']('me' as never, 'Ana');
  nav.touched('A', 'm');
  await settle();
  now.speakers = [me('Ana')];
  view['saveNames']();
  await settle();
  await last();
  expect(view['data']()?.speakers[0]?.name).toBe('Ana');
});

it('clicar de novo na reunião aberta durante a releitura não a perde', async () => {
  const { view, nav, now, reads, open } = disk();
  await open('m');
  now.audio = [];
  nav.touched('A', 'm');
  nav.open('A', 'm');
  await settle();
  reads.forEach((read) => read.arrive());
  await settle();
  expect(view['hasAudio']()).toBe(false);
});

it('a releitura que falha mantém o texto e mostra a falha', async () => {
  const { view, nav, reads, open } = disk();
  await open('m');
  nav.touched('A', 'm');
  reads.at(-1)!.fail('EBUSY');
  await settle();
  expect([view['data']()?.lines[0]?.text, view['failure']()]).toEqual(['velha', 'EBUSY']);
});

it('a releitura atrasada não aparece na reunião de mesmo id de outro projeto', async () => {
  const { view, nav, reads, open } = disk();
  await open('m');
  nav.touched('A', 'm');
  const late = reads.at(-1)!;
  await open('m', 'B');
  const shown = view['data']();
  late.arrive();
  await settle();
  expect(shown?.key).toContain('B');
  expect(view['data']()).toBe(shown);
  nav.touched('A', 'm');
  expect(reads).toHaveLength(3);
});

it('com o salvamento em andamento, sair espera por ele em vez de oferecer descartar o que já foi enviado', async () => {
  const { view, nav, confirm, now, open, correct } = disk();
  await open('m');
  correct();
  let finish!: () => void;
  Object.assign(view['api'].meetings, {
    correctLine: () => new Promise((resolve) => (finish = () => resolve({ lines: [said('nova')], notes: [], speakers: now.speakers }))),
  });
  view['saveLine']();
  nav.close();
  await settle();
  expect([confirm.question(), nav.reading()?.meetingId]).toEqual([null, 'm']);
  finish();
  await settle();
  expect([confirm.question(), nav.reading()]).toEqual([null, null]);
});

it('se o salvamento esperado falha, aí sim pergunta, e o texto continua lá', async () => {
  const { view, nav, confirm, open, correct } = disk();
  await open('m');
  correct();
  let fail!: () => void;
  Object.assign(view['api'].meetings, { correctLine: () => new Promise((_, reject) => (fail = () => reject(new Error('disco cheio')))) });
  Object.assign(view['ws'], { run: (action: () => Promise<void>) => action().catch(() => {}) });
  view['saveLine']();
  nav.close();
  fail();
  await settle();
  expect([confirm.question()?.action, view['editing']()?.text]).toEqual(['Descartar', 'nova']);
});

it.each([
  ['sem mudar nada', (text: string) => text, null],
  ['com o texto apagado', () => '', 'Descartar'],
])('o lápis aberto %s', async (_, typed, asked) => {
  const { view, nav, confirm, open } = disk();
  await open('m');
  view['openEditor'](0);
  view['editLine']({ text: typed('velha') });
  nav.close();
  expect(confirm.question()?.action ?? null).toBe(asked);
});

it.each([
  ['as Configurações (paleta ou barra lateral)', (ws: Workspace) => ws.show({ kind: 'configuracoes' })],
  ['outra etapa do mesmo projeto', (ws: Workspace) => void ws.open('A', 'ata')],
  ['outro projeto', (ws: Workspace) => void ws.open('B')],
])('com uma fala em correção, ir para %s pergunta antes', async (_, leave) => {
  const mounted = setup({ real: true });
  const { view, nav, confirm, ws } = mounted;
  Object.assign(mounted.injector.get(LINTEL_API).projects, { open: async (id: string) => ({ id, stages: [{ id: 'ata', status: 'nao-iniciada' }] }) });
  ws.view.set({ kind: 'projeto', id: 'A', stage: 'reunioes' });
  nav.open('A', 'm');
  await hear(mounted);
  view['editing'].set({ index: 0, text: 'x', speaker: 'me' } as never);
  const before = ws.view();
  leave(ws);
  await settle();
  expect(confirm.question()?.action).toBe('Descartar');
  confirm.answer(false);
  await settle();
  expect([ws.view(), view['editing']() !== null]).toEqual([before, true]);
  leave(ws);
  await settle();
  confirm.answer(true);
  await settle();
  expect([ws.view() === before, view['editing']()]).toEqual([false, null]);
});

it.each([
  ['voltar para onde está', [{ kind: 'configuracoes' }, { kind: 'projeto', id: 'A', stage: 'reunioes' }], { kind: 'projeto', id: 'A', stage: 'reunioes' }],
  ['pedir outro lugar', [{ kind: 'configuracoes' }, { kind: 'inicio' }], { kind: 'inicio' }],
])('enquanto salva, vale o último clique: %s', async (_, clicks, end) => {
  const mounted = setup({ real: true });
  const { view, nav, ws } = mounted;
  ws.view.set({ kind: 'projeto', id: 'A', stage: 'reunioes' });
  Object.assign(mounted.injector.get(LINTEL_API).meetings, { transcript: async () => ({ lines: [said('velha')], notes: [], speakers: [] }) });
  nav.open('A', 'm');
  await hear(mounted);
  let saved!: () => void;
  Object.assign(mounted.injector.get(LINTEL_API).meetings, { correctLine: () => new Promise((resolve) => (saved = () => resolve({ lines: [], notes: [], speakers: [] }))) });
  view['editing'].set({ index: 0, text: 'x', speaker: 'me' } as never);
  view['saveLine']();
  for (const click of clicks) ws.show(click as never);
  saved();
  await settle();
  expect(ws.view()).toEqual(end);
});

it('enquanto salva, voltar para a reunião aberta desiste da troca pedida antes', async () => {
  const { view, nav, open, correct } = disk();
  await open('m');
  correct();
  let saved!: () => void;
  Object.assign(view['api'].meetings, { correctLine: () => new Promise((resolve) => (saved = () => resolve({ lines: [], notes: [], speakers: [] }))) });
  view['saveLine']();
  nav.open('A', 'n');
  nav.open('A', 'm');
  saved();
  await settle();
  expect(nav.reading()?.meetingId).toBe('m');
});

it('o nome digitado e não salvo sobrevive a salvar a correção de uma fala', async () => {
  const { view, now, open, correct } = disk();
  await open('m');
  view['setDraft']('me' as never, 'Ana');
  correct();
  now.lines = [said('nova')];
  view['saveLine']();
  await settle();
  expect([view['drafts']()['me'], view['unsaved']()]).toEqual(['Ana', true]);
});

it('salvos os nomes, o espaço que sobrou no campo não conta como mudança', async () => {
  const { view, now, open } = disk();
  await open('m');
  view['setDraft']('me' as never, 'Ana ');
  now.speakers = [me('Ana')];
  view['saveNames']();
  await settle();
  expect([view['drafts']()['me'], view['unsaved']()]).toEqual(['Ana', false]);
});

// O salvamento fica pendurado até o teste mandar.
async function saving() {
  const mounted = disk();
  const { view, open, correct } = mounted;
  await open('m');
  correct();
  let end!: (error?: Error) => void;
  Object.assign(view['api'].meetings, { correctLine: () => new Promise((resolve, reject) => (end = (error) => (error ? reject(error) : resolve({ lines: [], notes: [], speakers: [] })))) });
  Object.assign(view['ws'], { run: (action: () => Promise<void>) => action().catch(() => {}) });
  view['saveLine']();
  return { ...mounted, end: (error?: Error) => end(error) };
}

it.each([
  ['grava', undefined],
  ['falha', new Error('disco cheio')],
])('cancelar a edição desiste da saída que esperava o salvamento, que depois %s', async (_, error) => {
  const { view, nav, confirm, end } = await saving();
  nav.close();
  view['cancelEditor']();
  end(error);
  await settle();
  expect([nav.reading()?.meetingId, confirm.question()]).toEqual(['m', null]);
});

it('saída de que a pessoa já desistiu não pergunta quando o salvamento falha', async () => {
  const { nav, confirm, end } = await saving();
  nav.open('A', 'n');
  nav.open('A', 'm');
  end(new Error('disco cheio'));
  await settle();
  expect(confirm.question()).toBeNull();
});

it('enquanto salva, o texto, o falante e os nomes não mudam', async () => {
  const { view } = await saving();
  view['editLine']({ text: 'digitado depois' });
  view['setDraft']('me' as never, 'Ana');
  expect([view['editing']()?.text, view['drafts']()['me'] ?? '']).toEqual(['nova', '']);
});

async function twoLines() {
  const mounted = disk();
  mounted.now.lines = [said('velha'), said('outra')];
  await mounted.open('m');
  mounted.view['openEditor'](0);
  return mounted;
}

it.each([
  [false, 0, 'digitado'],
  [true, 1, 'outra'],
])('o lápis de outra fala pergunta antes de apagar o que se digitou (%s)', async (discard, index, text) => {
  const { view, confirm } = await twoLines();
  view['editLine']({ text: 'digitado' });
  view['openEditor'](1);
  expect([confirm.question()?.action, view['editing']()?.index]).toEqual(['Descartar', 0]);
  confirm.answer(discard);
  await settle();
  expect([view['editing']()?.index, view['editing']()?.text]).toEqual([index, text]);
});

it('o lápis de outra fala, sem nada mudado, troca direto; o da mesma fala não apaga o digitado', async () => {
  const { view, confirm } = await twoLines();
  view['openEditor'](1);
  expect([confirm.question(), view['editing']()?.index]).toEqual([null, 1]);
  view['editLine']({ text: 'digitado' });
  view['openEditor'](1);
  expect([confirm.question(), view['editing']()?.text]).toEqual([null, 'digitado']);
});

it('"Agora não" desiste da saída que esperava o salvamento dos nomes', async () => {
  const { view, nav, open } = disk();
  await open('m');
  view['setDraft']('me' as never, 'Ana');
  let saved!: () => void;
  Object.assign(view['api'].meetings, { nameSpeakers: () => new Promise((resolve) => (saved = () => resolve({ lines: [], notes: [], speakers: [] }))) });
  view['saveNames']();
  nav.close();
  view['closeNames']();
  saved();
  await settle();
  expect(nav.reading()?.meetingId).toBe('m');
});

// A troca em todas as falas fica pendurada até o teste mandar.
async function replacing() {
  const mounted = disk();
  await mounted.open('m');
  mounted.view['openReplace']({ term: 'velha', replacement: 'nova', skip: null });
  let end!: (error?: Error) => void;
  Object.assign(mounted.view['api'].meetings, { correctEverywhere: () => new Promise((resolve, reject) => (end = (error) => (error ? reject(error) : resolve({ lines: [said('nova')], notes: [], speakers: [] })))) });
  mounted.view['replaceEverywhere']({ term: 'velha', replacement: 'nova', caseSensitive: false, lines: [0] } as never);
  return { ...mounted, end: (error?: Error) => end(error) };
}

it.each([
  ['grava', undefined, null],
  ['falha', new Error('disco cheio'), 'disco cheio'],
])('fechar "Trocar palavra" no meio do salvamento deixa sair, e depois ele %s', async (_, error, shown) => {
  const { view, nav, confirm, end } = await replacing();
  view['closeReplace']();
  expect(view['replacing']()).toBeNull();
  nav.close();
  expect([confirm.question(), nav.reading()]).toEqual([null, null]);
  end(error);
  await settle();
  expect(view['ws'].error()).toBe(shown);
});

it('fechar "Trocar palavra" desiste da saída que esperava o salvamento', async () => {
  const { view, nav, end } = await replacing();
  nav.close();
  view['closeReplace']();
  end();
  await settle();
  expect(nav.reading()?.meetingId).toBe('m');
});

it('sair enquanto o lápis de outra fala pergunta: a pergunta nova vale, e a velha não reabre nada', async () => {
  const { view, nav, confirm } = await twoLines();
  view['editLine']({ text: 'digitado' });
  view['openEditor'](1);
  nav.close();
  await settle();
  confirm.answer(true);
  await settle();
  expect([confirm.question(), view['editing'](), nav.reading()]).toEqual([null, null, null]);
});

it('trocar de fala só descarta a fala: o nome digitado fica, e só o falante mudado já pergunta', async () => {
  const { view, confirm } = await twoLines();
  view['setDraft']('me' as never, 'Ana');
  view['editLine']({ speaker: 'sistema:1' as never });
  view['openEditor'](1);
  expect(confirm.question()?.action).toBe('Descartar');
  confirm.answer(true);
  await settle();
  expect([view['editing']()?.index, view['drafts']()['me']]).toEqual([1, 'Ana']);
});

it.each([
  ['na mesma reunião, mostra o texto novo', false, 'nova'],
  ['já em outra reunião, não escreve nela', true, 'velha'],
])('o salvamento de "Trocar palavra" que termina com a caixa fechada, %s', async (_, left, text) => {
  const { view, nav, open, end } = await replacing();
  view['closeReplace']();
  if (left) await open('n');
  end();
  await settle();
  expect([nav.reading()?.meetingId, view['data']()?.lines[0]?.text, view['replacing'](), view['saving']()]).toEqual([left ? 'n' : 'm', text, null, false]);
});

it.each([
  ['a correção já entrou', async (m: Awaited<ReturnType<typeof twoLines>>) => {
    m.now.lines = [said('digitado'), said('outra')];
    m.view['saveLine']();
    await settle();
  }, null],
  ['a correção ainda grava', async (m: Awaited<ReturnType<typeof twoLines>>) => {
    Object.assign(m.view['api'].meetings, { correctLine: () => new Promise(() => {}) });
    m.view['saveLine']();
  }, 0],
  ['a edição foi fechada', async (m: Awaited<ReturnType<typeof twoLines>>) => m.view['cancelEditor'](), null],
])('"Descartar" respondido quando %s não abre a outra fala', async (_, meanwhile, index) => {
  const mounted = await twoLines();
  const { view, confirm } = mounted;
  view['editLine']({ text: 'digitado' });
  view['openEditor'](1);
  await meanwhile(mounted);
  confirm.answer(true);
  await settle();
  expect(view['editing']()?.index ?? null).toBe(index);
});

it('o nome digitado volta depois do "Agora não", mesmo com a reunião relida ou reaberta', async () => {
  const { view, nav, last, open } = disk();
  await open('m');
  view['setDraft']('me' as never, 'Ana');
  view['closeNames']();
  expect(view['nameRows']()).toBeNull();
  nav.touched('A', 'm');
  await last();
  view['openNames']('me' as never);
  expect.soft([view['drafts']()['me'], view['unsaved']()]).toEqual(['Ana', true]);
  view['closeNames']();
  await open('n');
  expect(view['drafts']()['me']).toBe('');
  await open('m');
  view['openNames']('me' as never);
  expect(view['drafts']()['me']).toBe('Ana');
});

it('o nome digitado para um falante que saiu da lista não vira edição escondida ao reabrir', async () => {
  const { view, now, open } = disk();
  const other = { ...me(), id: 's1', label: 'Falante 2' };
  now.speakers = [me(), other];
  await open('m');
  view['setDraft']('s1' as never, 'Bia');
  view['setDraft']('me' as never, 'Ana');
  view['closeNames']();
  now.speakers = [me()];
  await open('n');
  await open('m');
  expect(view['drafts']()).toEqual({ me: 'Ana' });
  view['setDraft']('me' as never, '');
  expect(view['unsaved']()).toBe(false);
});

it('"Trocar palavra" aberta sem nada digitado não é edição: não avisa o app, não pergunta e fecha ao sair', async () => {
  const { view, nav, confirm, setUnsaved, open } = disk();
  await open('m');
  view['openReplace']({ term: 'velha', replacement: 'nova', skip: 0 });
  await settle();
  expect(setUnsaved).not.toHaveBeenCalled();
  view['replaceTyped'].set(true);
  await settle();
  expect(setUnsaved.mock.calls).toEqual([[true]]);
  // Reaberta, começa do zero.
  view['closeReplace']();
  view['openReplace']({ term: '', replacement: '', skip: null });
  await settle();
  expect(setUnsaved.mock.calls).toEqual([[true], [false]]);
  nav.close();
  expect([confirm.question(), nav.reading(), view['replacing']()]).toEqual([null, null, null]);
});

it('a troca confirmada que falha continua por salvar, mesmo sem nada digitado', async () => {
  const { view, nav, confirm, end } = await replacing();
  nav.close();
  end(new Error('disco cheio'));
  await settle();
  expect([confirm.question()?.action, view['replaceError']()]).toEqual(['Descartar', 'disco cheio']);
});

it.each(['descartado', 'salvo'])('o nome %s não volta ao reabrir a reunião', async (end) => {
  const { view, confirm, now, open } = disk();
  await open('m');
  view['setDraft']('me' as never, 'Ana');
  if (end === 'salvo') {
    now.speakers = [me('Ana Maria')];
    view['saveNames']();
    await settle();
  }
  const leave = open('n');
  if (end === 'descartado') confirm.answer(true);
  await leave;
  await open('m');
  expect(view['drafts']()['me']).toBe(end === 'salvo' ? 'Ana Maria' : '');
});

it('avisa o app quando há algo por salvar, e quando deixa de haver', async () => {
  const { view, setUnsaved, injector, now, open, correct } = disk();
  await open('m');
  view['openEditor'](0);
  await settle();
  expect(setUnsaved).not.toHaveBeenCalled();
  correct();
  await settle();
  expect(setUnsaved.mock.calls).toEqual([[true]]);
  now.lines = [said('nova')];
  view['saveLine']();
  await settle();
  expect(setUnsaved.mock.calls).toEqual([[true], [false]]);
  view['editing'].set({ index: 0, text: 'x', speaker: 'me' } as never);
  await settle();
  injector.destroy();
  expect(setUnsaved.mock.calls).toEqual([[true], [false], [true], [false]]);
});

/** Digita na primeira fala e "derruba" a tela: só o que foi para o disco passa adiante. */
async function typedAndCrashed(text = 'nova') {
  const before = disk();
  await before.open('m');
  before.view['openEditor'](0);
  before.view['editLine']({ text });
  await settle();
  return before.stored;
}

async function reopened(stored: Map<string, LineDraft>, lines = [said('velha')]) {
  const after = disk(stored);
  after.now.lines = lines;
  await after.lineDrafts.load();
  await after.open('m');
  return after;
}

it('o que se digitava numa fala volta depois da queda, na mesma fala e sem salvar', async () => {
  const stored = await typedAndCrashed();
  const { view, setUnsaved } = await reopened(stored, [{ ...said('antes dela'), end: 3 }, said('velha')]);
  expect(view['editing']()).toMatchObject({ index: 1, text: 'nova', speaker: 'me', restored: true });
  expect(view['data']()?.lines[1]?.text).toBe('velha');
  expect(setUnsaved.mock.calls).toEqual([[true]]);
  expect(stored.size).toBe(1);
});

it.each(['cancelar', 'salvar', 'descartar', 'voltar ao texto da fala'])('%s apaga o rascunho, e ele não volta', async (end) => {
  const { view, nav, confirm, now, stored, open, lineDrafts } = disk();
  await open('m');
  view['openEditor'](0);
  view['editLine']({ text: 'nova' });
  await settle();
  expect(stored.size).toBe(1);
  if (end === 'cancelar') view['cancelEditor']();
  else if (end === 'salvar') {
    now.lines = [said('nova')];
    view['saveLine']();
  } else if (end === 'descartar') {
    nav.close();
    confirm.answer(true);
  } else view['editLine']({ text: 'velha' });
  await settle();
  expect(stored.size).toBe(0);
  await lineDrafts.load();
  expect(lineDrafts.recovered()).toEqual([]);
});

it('o salvamento que falha mantém o rascunho', async () => {
  const { view, injector, stored, open, ws } = disk();
  await open('m');
  Object.assign(ws, { run: (action: () => Promise<void>) => action().catch(() => undefined) });
  Object.assign(injector.get(LINTEL_API).meetings, { correctLine: async () => Promise.reject(new Error('EBUSY')) });
  view['openEditor'](0);
  view['editLine']({ text: 'nova' });
  view['saveLine']();
  await settle();
  expect([view['editing']()?.text, stored.size]).toEqual(['nova', 1]);
});

it.each([
  ['o texto mudou', [said('outra')]],
  ['o tempo mudou', [{ ...said('velha'), start: 1 }]],
  ['o falante mudou', [{ ...said('velha'), speaker: 'sistema:0' }, { ...said('outra'), start: 9 }]],
  ['o falante escolhido saiu da reunião', [{ ...said('velha'), speaker: 'sistema:0' }]],
  ['a fala sumiu', []],
  ['há duas iguais', [said('velha'), said('velha')]],
])('se %s, o texto fica à parte para copiar e não entra em fala nenhuma', async (_, lines) => {
  const stored = await typedAndCrashed();
  const { view, setUnsaved } = await reopened(stored, lines);
  expect(view['editing']()).toBeNull();
  expect(view['orphans']().map((o) => o.text)).toEqual(['nova']);
  expect(setUnsaved).not.toHaveBeenCalled();
  expect(stored.size).toBe(1);
  view['discardOrphan'](view['orphans']()[0]!);
  await settle();
  expect([view['orphans'](), stored.size]).toEqual([[], 0]);
});

it('a transcrição que não abre ainda deixa ler o que se digitou', async () => {
  const after = disk(await typedAndCrashed());
  await after.lineDrafts.load();
  after.nav.open('A', 'm');
  await settle();
  after.reads.at(-1)!.fail('corrompida');
  await settle();
  expect(after.view['orphans']().map((o) => o.text)).toEqual(['nova']);
});

it('a queda entre salvar a fala e apagar o rascunho não pede nada à pessoa', async () => {
  const stored = await typedAndCrashed('  nova ');
  const { view } = await reopened(stored, [said('nova')]);
  await settle();
  expect([view['editing'](), view['orphans'](), stored.size]).toEqual([null, [], 0]);
});

it('o rascunho que chega com outra fala em edição espera a vez', async () => {
  const stored = await typedAndCrashed();
  const { view, open, lineDrafts } = disk(stored);
  await open('m');
  view['openEditor'](0);
  view['editLine']({ text: 'mais nova' });
  await settle();
  await lineDrafts.load();
  await settle();
  expect(view['editing']()?.text).toBe('mais nova');
  view['cancelEditor']();
  await settle();
  expect(view['editing']()).toMatchObject({ text: 'nova', restored: true });
});

it('na aba Fontes, só para ler, o rascunho nem aparece', async () => {
  const stored = await typedAndCrashed();
  const after = disk(stored);
  Object.assign(after.view, { readOnly: signal(true) });
  await after.lineDrafts.load();
  await after.open('m');
  expect([after.view['editing'](), after.view['orphans'](), stored.size]).toEqual([null, [], 1]);
});
