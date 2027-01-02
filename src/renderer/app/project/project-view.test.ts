/// <reference lib="dom" />
import '@angular/compiler';
import { afterEveryRender, effect, ElementRef, Injector, runInInjectionContext, signal } from '@angular/core';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { LINTEL_API } from '../core/api';
import { Confirm } from '../core/confirm';
import { Workspace } from '../core/workspace';
import { ArchitecturePanel } from '../diagram/architecture-panel';
import { MeetingNav } from '../meetings/meeting-nav';
import { Recorder } from '../meetings/recorder';
import { ProjectView } from './project-view';

// Só os comandos: sem janela, sem efeitos, e o "depois de desenhar" roda na hora.
vi.mock('@angular/core', async (original) => ({
  ...await original<typeof import('@angular/core')>(),
  effect: vi.fn(),
  afterEveryRender: vi.fn(),
  afterNextRender: (run: () => void) => run(),
}));

const saved = new Map<string, string>();
let modal: object | null = null;

beforeEach(() => {
  saved.clear();
  modal = null;
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => saved.get(k) ?? null,
    setItem: (k: string, v: string) => void saved.set(k, v),
    removeItem: (k: string) => void saved.delete(k),
  });
  vi.stubGlobal('document', { querySelector: () => modal, activeElement: null });
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
});
afterEach(() => void vi.unstubAllGlobals());

function setup() {
  const stage = signal<'requisitos' | 'ata' | 'reunioes'>('requisitos');
  const question = signal<object | null>(null);
  const project = signal({ id: 'A', stages: [{ id: 'ata', status: '' }, { id: 'requisitos', status: '' }, { id: 'reunioes', status: '' }] });
  const open = vi.fn(async (_id: string, next: 'requisitos' | 'ata' | 'reunioes') => stage.set(next));
  const injector = Injector.create({ providers: [
    { provide: LINTEL_API, useValue: {} },
    { provide: Workspace, useValue: { openProject: project, open, view: () => ({ kind: 'projeto', stage: stage() }) } },
    { provide: Confirm, useValue: { question } },
    { provide: MeetingNav, useValue: { reading: signal(null) } },
    { provide: Recorder, useValue: { state: () => 'parado', projectId: () => null } },
    { provide: ElementRef, useValue: { nativeElement: { querySelector: () => null } } },
  ] });
  const view = runInInjectionContext(injector, () => new ProjectView());
  const chat = { focusComposer: vi.fn(), sendReview: vi.fn(async () => {}), reveal: vi.fn(), generate: vi.fn(async () => {}) };
  Object.assign(view, { chat: signal(chat), painel: signal(undefined), doca: signal(undefined) });
  return { view, chat, stage, question, project, open };
}

function press(view: ProjectView, key: string, extra: Partial<KeyboardEvent> = {}) {
  const event = { key, code: key === 'j' ? 'KeyJ' : 'Backslash', ctrlKey: true, altKey: false, shiftKey: false, repeat: false, preventDefault: vi.fn(), ...extra };
  view['shortcut'](event as unknown as KeyboardEvent);
  return event;
}

it.each(['conversa', 'documento', 'ambos', 'lixo {', ''])('o painel começa fechado, mesmo com "%s" gravado em lintel.foco', (old) => {
  saved.set('lintel.foco', old);
  expect(setup().view['open']()).toBe(false);
});

it('Ctrl+J abre na conversa, com o campo focado, e fecha', () => {
  const { view, chat } = setup();
  press(view, 'j');
  expect(view['open']()).toBe(true);
  expect(chat.focusComposer).toHaveBeenCalledTimes(1);
  press(view, 'J');
  expect(view['open']()).toBe(false);
});

it('Ctrl+\\ continua abrindo e fechando', () => {
  const { view } = setup();
  press(view, '\\');
  expect(view['open']()).toBe(true);
  press(view, '\\');
  expect(view['open']()).toBe(false);
});

it('tecla presa, Ctrl+Shift+J e AltGr não mexem no painel', () => {
  const { view } = setup();
  press(view, 'j', { repeat: true });
  press(view, 'J', { shiftKey: true });
  press(view, 'j', { altKey: true });
  press(view, 'j', { ctrlKey: false });
  expect(view['open']()).toBe(false);
});

it('com pergunta de confirmação, diálogo ou busca abertos, o atalho não age por trás', () => {
  const { view, question } = setup();
  question.set({ title: 'Arquivar?' });
  press(view, 'j');
  question.set(null);
  modal = {};
  press(view, 'j');
  press(view, '\\');
  expect(view['open']()).toBe(false);
});

it('abrir outra etapa volta a fechar o painel', () => {
  const { view, stage } = setup();
  press(view, 'j');
  expect(view['open']()).toBe(true);
  stage.set('ata');
  expect(view['open']()).toBe(false);
});

it('a revisão do documento abre o painel e sai pela conversa', () => {
  const { view, chat } = setup();
  view['sendReview']('Ajuste o RF-01');
  expect(view['open']()).toBe(true);
  expect(chat.sendReview).toHaveBeenCalledWith('Ajuste o RF-01');
});

it('o painel tem 400px, ou a largura que a pessoa deixou, sem apertar o documento', () => {
  const narrow = setup().view;
  narrow['areaWidth'].set(1200);
  expect(narrow['panelWidth']()).toBe(400);

  saved.set('lintel.conversa', '0.5');
  const wide = setup().view;
  wide['areaWidth'].set(1200);
  expect(wide['panelWidth']()).toBe(600);
  wide['areaWidth'].set(850);
  expect(wide['panelWidth']()).toBe(425);
});

it('sem espaço para os dois mínimos, o painel aberto cobre o documento; com espaço, fica ao lado', () => {
  saved.set('lintel.conversa', '0.4');
  const { view } = setup();
  const at = (area: number) => {
    view['areaWidth'].set(area);
    return [view['covers'](), view['panelWidth']()];
  };
  expect(at(584)[0]).toBe(false); // Fechado, não cobre nada.
  view['open'].set(true);
  expect(at(494)).toEqual([true, 494]);
  expect(at(759)).toEqual([true, 759]);
  expect(at(760)).toEqual([false, 400]);
  expect(at(1200)).toEqual([false, 480]);
});

it('sem a área medida nada é coberto, e trocar de etapa descobre o documento', () => {
  const { view, stage } = setup();
  view['open'].set(true);
  expect([view['covers'](), view['panelWidth']()]).toEqual([false, 400]);
  view['areaWidth'].set(584);
  expect(view['covers']()).toBe(true);
  stage.set('ata');
  expect(view['covers']()).toBe(false);
});

/** O documento e o painel de mentira, com o foco em `at`; `render` faz o que o app faz a cada desenho. */
function covering(at: string) {
  vi.mocked(afterEveryRender).mockClear();
  const world = setup();
  const focused: string[] = [];
  const body = { closest: () => null };
  const page = { querySelector: () => modal, body, activeElement: at === 'body' ? body : at };
  vi.stubGlobal('document', page);
  const to = (name: string) => ({ focus: () => void focused.push(name) });
  Object.assign(world.view, {
    documento: signal({ nativeElement: { contains: (el: unknown) => el === 'documento' } }),
    painel: signal({ nativeElement: { querySelector: (s: string) => (s.startsWith('#') ? to(s) : null), contains: (el: unknown) => el === 'painel' } }),
    host: { nativeElement: { querySelector: () => to('barra'), contains: (el: unknown) => el === 'barra' } },
  });
  const spec = vi.mocked(afterEveryRender).mock.calls[0]?.[0] as unknown as { read(): void } | undefined;
  world.view['open'].set(true);
  world.view['areaWidth'].set(584);
  return { ...world, focused, body, page, render: () => spec!.read() };
}

it.each([
  ['no documento', 'documento', ['#aba-conversa']],
  ['em lugar nenhum', 'body', ['#aba-conversa']],
  ['no painel', 'painel', []],
])('cobrindo, com o foco %s: o painel só pega o foco que a pessoa não veria', (_, at, moved) => {
  const { view, focused, render } = covering(at);
  view['areaWidth'].set(1200);
  render();
  expect(focused).toEqual([]);
  view['areaWidth'].set(584);
  modal = {}; // Um diálogo do documento na frente: o foco é dele.
  render();
  expect(focused).toEqual([]);
  modal = null;
  render();
  expect(focused).toEqual(moved);
});

it('cobrindo, o Esc sem foco fecha o painel e não chega ao diagrama; com diálogo ou busca na frente, não', () => {
  const { view, body, focused } = covering('body');
  const escape = () => press(view, 'Escape', { ctrlKey: false, target: body as unknown as EventTarget }).preventDefault;
  modal = {};
  expect(escape()).not.toHaveBeenCalled();
  expect(view['open']()).toBe(true);
  modal = null;
  expect(escape()).toHaveBeenCalledOnce();
  expect([view['open'](), focused]).toEqual([false, ['barra']]);
  view['open'].set(true);
  view['areaWidth'].set(1200); // Ao lado, o Esc sem foco continua sendo do diagrama.
  expect(escape()).not.toHaveBeenCalled();
  expect(view['open']()).toBe(true);
});

it('cobrindo, o Esc com o foco na barra fecha o painel; na barra lateral, não', () => {
  const { view } = covering('barra');
  const escape = (at: string) => press(view, 'Escape', { ctrlKey: false, target: Object.assign(Object(at), { closest: () => null }) }).preventDefault;
  Object.assign(view['host'].nativeElement, { contains: (el: unknown) => String(el) === 'barra' });
  expect(escape('lateral')).not.toHaveBeenCalled();
  expect(view['open']()).toBe(true);
  expect(escape('barra')).toHaveBeenCalledOnce();
  expect(view['open']()).toBe(false);
});

it.each([584, 1200])('com o menu da barra aberto, o Esc fecha só ele e devolve o foco ao botão (área de %i)', (width) => {
  const { view } = covering('item');
  const button = { focus: vi.fn() };
  const menu = { contains: (el: unknown) => el === 'item', querySelector: () => button };
  Object.assign(view, { host: { nativeElement: { querySelector: () => menu, contains: () => true } } });
  view['areaWidth'].set(width);
  view['menuOpen'].set(true);
  const { preventDefault } = press(view, 'Escape', { ctrlKey: false, target: { closest: () => null } as unknown as EventTarget });
  expect([view['menuOpen'](), view['open']()]).toEqual([false, true]);
  expect(button.focus).toHaveBeenCalledOnce();
  expect(preventDefault).toHaveBeenCalledOnce();
});

it('na Reunião, um trecho pedido com o painel cobrindo mostra a transcrição', () => {
  const { view, stage, focused } = covering('painel');
  stage.set('reunioes');
  view['open'].set(true);
  const reading = { projectId: 'A', meetingId: 'm', at: 1, text: null, seq: 1 };
  view['readingArrived']({ ...reading, projectId: 'B' });
  expect(view['open']()).toBe(true);
  view['readingArrived'](reading);
  expect([view['open'](), focused]).toEqual([false, ['barra']]);
  view['areaWidth'].set(1200);
  view['open'].set(true);
  view['readingArrived'](reading);
  expect(view['open']()).toBe(true);
});

it('a janela encolhe no meio do arraste do divisor: o arraste acaba, e não volta com o divisor', () => {
  const { view } = setup();
  view['open'].set(true);
  view['areaWidth'].set(1200);
  view['dragging'].set(true);
  expect(view['dragging']()).toBe(true);
  view['areaWidth'].set(584);
  expect(view['dragging']()).toBe(false);
  view['areaWidth'].set(1200);
  expect(view['dragging']()).toBe(false);
});

it.each(['body', 'painel'])('cobrindo, sair dos detalhes sem a caixa à vista leva o foco ao botão da barra (foco em %s)', (at) => {
  const { view, focused } = covering(at);
  Object.assign(view, { panel: signal({ item: () => ({ node: { id: 'api' } }), requirements: () => null, closeItem: () => {} }) });
  view['closeItem']();
  expect([view['open'](), focused]).toEqual([false, ['barra']]);
});

it('cobrindo o documento, sair dos detalhes volta ao diagrama, e o Esc não chega à tela ampliada', () => {
  const { view } = setup();
  const closeItem = vi.fn();
  Object.assign(view, {
    panel: signal({ item: () => ({ node: { id: 'api' } }), requirements: () => null, closeItem }),
    painel: signal({ nativeElement: { querySelector: () => null, contains: () => true } }),
    host: { nativeElement: { querySelector: () => ({ focus: () => {} }) } },
  });
  view['areaWidth'].set(584);
  view['open'].set(true);
  const preventDefault = vi.fn();
  view['escape']({ defaultPrevented: false, preventDefault, target: { closest: () => null } } as unknown as Event);
  expect(view['open']()).toBe(false);
  expect(closeItem).toHaveBeenCalledExactlyOnceWith(true);
  expect(preventDefault).toHaveBeenCalledOnce();
});

it('Esc fecha o painel, mas não o que está atrás de um diálogo ou de um seletor aberto nele', () => {
  const { view } = setup();
  let picker: object | null = null;
  // O botão do raciocínio também tem aria-expanded, mas sem popup: aberto, não segura o Esc.
  const querySelector = (selector: string) => (selector.includes('[aria-haspopup]') ? picker : {});
  Object.assign(view, { painel: signal({ nativeElement: { querySelector, contains: () => false } }) });
  const preventDefault = vi.fn();
  const escape = (inDialog: boolean) =>
    view['escape']({ defaultPrevented: false, preventDefault, target: { closest: () => (inDialog ? {} : null) } } as unknown as Event);
  view['open'].set(true);
  escape(true);
  expect(preventDefault).not.toHaveBeenCalled();
  picker = { checkVisibility: () => false }; // Numa aba escondida: não segura o Esc.
  escape(false);
  expect([view['open'](), preventDefault.mock.calls.length]).toEqual([false, 0]);
  view['open'].set(true);
  picker = { checkVisibility: () => true };
  escape(false);
  expect(view['open']()).toBe(true);
  expect(preventDefault).toHaveBeenCalledOnce(); // Assim a tela ampliada também não sai por este Esc.
  picker = null;
  escape(false);
  expect(view['open']()).toBe(false);
});

it.each(['abc', '-1', '7', 'Infinity', ''])('largura gravada "%s" não vale: o painel abre com 400px', (saved_) => {
  saved.set('lintel.conversa', saved_);
  const { view } = setup();
  view['areaWidth'].set(1200);
  expect(view['panelWidth']()).toBe(400);
});

it('fechar com o foco dentro do painel devolve o foco: ao campo embaixo, ou ao botão da barra se não há campo', () => {
  const focused: string[] = [];
  const button = (name: string) => ({ focus: () => void focused.push(name) });
  const host = { querySelector: () => button('barra') };
  const { view } = setup();
  Object.assign(view, { host: { nativeElement: host }, painel: signal({ nativeElement: { contains: () => true } }) });
  view['closePanel']();
  Object.assign(view, { doca: signal({ nativeElement: { querySelector: () => button('doca') } }) });
  view['closePanel']();
  expect(focused).toEqual(['barra', 'doca']);
});

/** Requisitos com documento: o painel do documento diz que há pendências, e as três seções contam. */
function withPending(counts = [0, 2, 1]) {
  const world = setup();
  const [change, coverage, agenda] = counts.map((n) => ({ pending: () => n, clear: () => !n, refresh: vi.fn(async () => {}) }));
  Object.assign(world.view, {
    panel: signal({ item: () => null, requirements: () => ({ versions: [] }), closeItem: () => {} }),
    change: signal(change),
    coverage: signal(coverage),
    agenda: signal(agenda),
  });
  return { ...world, agenda: agenda! };
}

it('o aviso do documento soma as pendências e abre a aba delas, relendo a pauta', () => {
  const { view, agenda } = withPending();
  expect(view['count']()).toBe(3);
  expect(view['notice']()).toBe('2 falas sem requisito e 1 pergunta ou pendência em aberto');
  view['openPending']();
  expect([view['open'](), view['tab'](), view['notice']()]).toEqual([true, 'pendencias', null]);
  expect(agenda.refresh).toHaveBeenCalled();
});

it('nada pendente: sem número e sem aviso', () => {
  const { view } = withPending([0, 0, 0]);
  expect([view['count'](), view['notice'](), view['nothingPending']()]).toEqual([0, null, true]);
});

it('o botão da barra só cita o Ctrl+J quando ele fecha o painel', () => {
  const { view } = withPending();
  view['openPending']();
  expect(view['toggleTitle']()).toBe('Fechar o painel');
  view['openPanel']();
  expect(view['toggleTitle']()).toBe('Fechar o painel (Ctrl+J)');
});

it('Ctrl+J, o campo embaixo, a revisão e o "Gerar" levam à Conversa', () => {
  const { view, chat } = withPending();
  Object.assign(chat, { startStage: vi.fn() });
  for (const go of [() => press(view, 'j'), () => view['openPanel'](), () => view['sendReview']('x'), () => view['startStage']()]) {
    view['openPending']();
    go();
    expect([view['open'](), view['tab']()]).toEqual([true, 'conversa']);
  }
  press(view, 'j');
  expect(view['open']()).toBe(false);
});

it('etapa sem pendências não tem a aba: o painel mostra a Conversa', () => {
  const { view } = setup();
  view['chosenTab'].set('pendencias');
  expect([view['tab'](), view['count'](), view['notice']()]).toEqual(['conversa', 0, null]);
});

it('setas trocam de aba e o foco vai junto', () => {
  const { view } = withPending();
  const focused: string[] = [];
  Object.assign(view, { painel: signal({ nativeElement: { querySelector: (s: string) => ({ focus: () => focused.push(s) }) } }) });
  const arrow = (key: string) => view['switchTab']({ key, preventDefault: vi.fn() } as unknown as KeyboardEvent);
  arrow('ArrowRight');
  expect(view['tab']()).toBe('pendencias');
  arrow('ArrowLeft');
  expect(view['tab']()).toBe('conversa');
  expect(focused).toEqual(['#aba-pendencias', '#aba-conversa']);
});

it('o aviso de consentimento surgindo com Pendências à frente traz a Conversa', () => {
  vi.mocked(effect).mockClear();
  const { view } = withPending();
  view['openPending']();
  Object.assign(view, { activity: signal({ consent: true }) });
  const consent = vi.mocked(effect).mock.calls.map(([run]) => run).find((run) => String(run).includes('consent'))!;
  consent(() => {});
  expect([view['open'](), view['tab']()]).toEqual([true, 'conversa']);
});

it('o painel tem quatro abas com pendências, três sem; as setas dão a volta', () => {
  expect(setup().view['tabs']()).toEqual(['conversa', 'fontes', 'historico']);
  const { view } = withPending();
  expect(view['tabs']()).toEqual(['conversa', 'pendencias', 'fontes', 'historico']);
  const arrow = (key: string) => view['switchTab']({ key, preventDefault: vi.fn() } as unknown as KeyboardEvent);
  arrow('ArrowLeft');
  expect(view['tab']()).toBe('historico');
  arrow('Home');
  arrow('End');
  arrow('ArrowRight');
  expect(view['tab']()).toBe('conversa');
});

it('um trecho pedido abre as Fontes, menos na Reunião, onde ele é o documento', () => {
  const { view, stage } = setup();
  const reading = { projectId: 'A', meetingId: 'm', at: 1, text: null, seq: 1 };
  view['readingArrived']({ ...reading, projectId: 'B' });
  expect(view['open']()).toBe(false);
  view['readingArrived'](reading);
  expect([view['open'](), view['tab']()]).toEqual([true, 'fontes']);
  stage.set('reunioes');
  view['readingArrived'](reading);
  expect(view['open']()).toBe(false);
});

it('"Versão N" abre o Histórico, e Ctrl+J dali volta à Conversa', () => {
  const { view } = setup();
  view['openTab']('historico');
  expect([view['open'](), view['tab']()]).toEqual([true, 'historico']);
  press(view, 'j');
  expect([view['open'](), view['tab']()]).toEqual([true, 'conversa']);
});

function choosing() {
  const setupResult = setup();
  const item = signal<{ node: { id: string } } | null>(null);
  const panel = { item, requirements: () => null, closeItem: vi.fn(() => item.set(null)) };
  Object.assign(setupResult.view, { panel: signal(panel) });
  const choose = (id: string) => {
    item.set({ node: { id } });
    setupResult.view['showItem'](id);
  };
  return { ...setupResult, panel, choose };
}

it('escolher um item abre o painel nos detalhes dele', () => {
  const { view, choose } = choosing();
  choose('api');
  expect([view['open'](), view['tab'](), view['tabs']()[0]]).toEqual([true, 'item', 'item']);
});

it('sem item, a aba de detalhes some e o painel fica na conversa', () => {
  const { view, choose, panel } = choosing();
  choose('api');
  panel.closeItem();
  view['showItem'](null);
  expect([view['open'](), view['tab'](), view['tabs']().includes('item')]).toEqual([true, 'conversa', false]);
});

it('Esc no painel sai primeiro dos detalhes e só depois fecha; fechar o painel desmarca o item', () => {
  const { view, choose, panel } = choosing();
  const event = { defaultPrevented: false, target: { closest: () => null } } as unknown as Event;
  choose('api');
  // Com a tela ampliada, o Esc é dela: nem os detalhes nem o painel saem.
  const shown = view['host'];
  Object.assign(view, { host: { nativeElement: { querySelector: () => ({}) } } });
  view['escape'](event);
  expect([panel.item() === null, view['open']()]).toEqual([false, true]);
  Object.assign(view, { host: shown });
  view['escape'](event);
  expect([panel.item(), view['open']()]).toEqual([null, true]);
  view['escape'](event);
  expect(view['open']()).toBe(false);
  choose('api');
  view['closePanel']();
  expect(panel.item()).toBeNull();
});

it('o item que some do arquivo e volta não tira a pessoa da Conversa', async () => {
  const { view } = setup();
  const drawn = { problems: [], requirements: [], diagram: { nodes: [{ id: 'api' }] }, architecture: { components: [], chokepoints: [], decisions: [] } };
  let file: object = drawn;
  const state = {
    api: { artifacts: { architecture: async () => structuredClone(file) }, hunch: { beside: async () => null } },
    beside: signal(null),
    ws: { run: (action: () => Promise<void>) => action() },
    projectId: () => 'p',
    view: signal<unknown>(null),
    answered: signal([]),
    hunches: () => new Map(),
    selected: signal<string | null>(null),
    positions: signal(null),
    moves: 0,
    saver: { write: async () => undefined },
  };
  Object.assign(view, { panel: signal({ item: () => ArchitecturePanel.prototype['describeItem'].call(state as never), requirements: () => null }) });
  // Faz o papel do efeito, que aqui não roda.
  let shown: string | null = null;
  const follow = () => {
    const id = view['itemId']();
    if (id !== shown) view['showItem']((shown = id));
  };
  const reload = async () => {
    ArchitecturePanel.prototype['load'].call(state as never);
    await new Promise((resolve) => setTimeout(resolve));
    follow();
  };
  await reload();
  state.selected.set('api');
  follow();
  expect(view['tab']()).toBe('item');
  view['chosenTab'].set('conversa');

  file = { ...drawn, architecture: null };
  await reload();
  file = drawn;
  await reload();
  expect(view['tab']()).toBe('conversa');
});

it.each([
  ['nao-iniciada', false, false],
  ['desatualizada', false, true],
  ['esperando-voce', true, true],
])('aprovou e a seguinte está %s (para trás: %s): troca de tela, abre a conversa e o agente começa', (status, behind, update) => {
  const { view, chat, stage, project, open } = setup();
  stage.set('ata');
  project.update((p) => ({ ...p, stages: p.stages.map((s) => (s.id === 'requisitos' ? { ...s, status, behind } : { ...s, status: 'aprovada' })) }));
  view['advance']('ata');
  expect(open).toHaveBeenCalledWith('A', 'requisitos');
  expect([view['open'](), view['tab']()]).toEqual([true, 'conversa']);
  expect(chat.generate).toHaveBeenCalledExactlyOnceWith(update);
});

it.each(['esperando-voce', 'aprovada', 'rodando'])('aprovou e a seguinte está %s: só troca de tela', (status) => {
  const { view, chat, stage, project } = setup();
  stage.set('ata');
  project.update((p) => ({ ...p, stages: p.stages.map((s) => ({ ...s, status: s.id === 'ata' ? 'aprovada' : status })) }));
  view['advance']('ata');
  expect(stage()).toBe('requisitos');
  expect(view['open']()).toBe(false);
  expect(chat.generate).not.toHaveBeenCalled();
});

it('aprovou uma versão que já nasceu desatualizada: fica nela e nada começa', () => {
  const { view, chat, stage, project, open } = setup();
  stage.set('ata');
  project.update((p) => ({ ...p, stages: p.stages.map((s) => ({ ...s, status: s.id === 'ata' ? 'desatualizada' : 'nao-iniciada' })) }));
  view['advance']('ata');
  expect(open).not.toHaveBeenCalled();
  expect(chat.generate).not.toHaveBeenCalled();
});

it('aprovar a última etapa fica nela', () => {
  const { view, open } = setup();
  view['advance']('reunioes');
  expect(open).not.toHaveBeenCalled();
});

it('o trilho diz o mesmo estado do início e da paleta, no sinal e no nome', () => {
  const { view, project } = setup();
  const rail = (ata: string) => {
    project.set({ id: 'A', stages: [{ id: 'reunioes', label: 'Reunião', status: 'nao-iniciada' }, { id: 'ata', label: 'Ata', status: ata }] } as never);
    return view['rail']().map(({ mark, name }) => [mark, name]);
  };
  // Pode haver reunião transcrita, e a lista não sabe: nada a afirmar.
  expect(rail('nao-iniciada')).toEqual([['neutro', 'Reunião'], ['falta', 'Ata: não iniciada']]);
  expect(rail('esperando-voce')).toEqual([['feito', 'Reunião: feita'], ['revisar', 'Ata: esperando você']]);
  expect(rail('desatualizada')[1]).toEqual(['atualizar', 'Ata: desatualizada']);
  expect(rail('rodando')[1]).toEqual(['rodando', 'Ata: rodando']);
});
