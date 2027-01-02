import '@angular/compiler';
import { effect, ElementRef, Injector, runInInjectionContext, signal } from '@angular/core';
import { expect, it, vi } from 'vitest';
import type { DiffFile, StageId, StageStatus, StageVersion } from '../../../shared/contracts';
import { LINTEL_API } from '../core/api';
import { Workspace } from '../core/workspace';
import { describeVersion, HistoryTab } from './history-tab';

vi.mock('@angular/core', async (original) => ({ ...await original<typeof import('@angular/core')>(), effect: vi.fn(), afterNextRender: vi.fn() }));

const version = (hash: string) => ({ hash, message: hash, date: '2026-12-20' }) as StageVersion;

function setup() {
  let resolve!: (files: DiffFile[]) => void;
  const diff = vi.fn(() => new Promise<DiffFile[]>((done) => (resolve = done)));
  const error = signal<string | null>(null);
  const element: { offsetParent?: null } = {};
  const status = signal<StageStatus>('aprovada');
  const verification = signal<'checking' | 'slow' | 'failed' | null>(null);
  const openProject = () => ({ id: 'A', stages: [{ id: 'ata', status: 'aprovada' }, { id: 'requisitos', status: status() }] });
  const injector = Injector.create({ providers: [
    { provide: LINTEL_API, useValue: { projects: { diff } } },
    { provide: Workspace, useValue: { run: (action: () => Promise<void>) => action(), error, openProject, verification } },
    { provide: ElementRef, useValue: { nativeElement: element } },
  ] });
  const tab = runInInjectionContext(injector, () => new HistoryTab());
  const stage = signal<StageId>('requisitos');
  const restored = signal(false);
  const versions = signal([version('b'), version('a')]);
  Object.assign(tab, { projectId: signal('A'), stage, versions, busy: signal(false), restored, loaded: signal(true) });
  const settle = vi.mocked(effect).mock.lastCall![0] as unknown as () => void;
  return { tab, stage, restored, versions, diff, error, element, status, verification, settle, resolve: (files: DiffFile[]) => resolve(files) };
}

const FILES: DiffFile[] = [{ path: 'requisitos.md', change: 'mudou', lines: [] }];

it('abrir uma versão mostra o que ela mudou; clicar de novo fecha', async () => {
  const { tab, diff, resolve } = setup();
  const pending = tab['toggle'](version('a'));
  resolve(FILES);
  await pending;
  expect(diff).toHaveBeenCalledWith('A', 'requisitos', 'a');
  expect([tab['open'](), tab['files']()]).toEqual(['a', FILES]);
  await tab['toggle'](version('a'));
  expect([tab['open'](), tab['files']()]).toEqual([null, null]);
});

it('a comparação que chega depois de trocar de etapa não aparece', async () => {
  const { tab, stage, resolve } = setup();
  const pending = tab['toggle'](version('a'));
  stage.set('ata');
  resolve(FILES);
  await pending;
  expect([tab['open'](), tab['files']()]).toEqual([null, null]);
});

it('a comparação atrasada de outra versão não toma o lugar da aberta', async () => {
  const { tab, diff } = setup();
  const answers: ((files: DiffFile[]) => void)[] = [];
  diff.mockImplementation(() => new Promise<DiffFile[]>((done) => void answers.push(done)));
  const first = tab['toggle'](version('a'));
  const second = tab['toggle'](version('b'));
  answers[1]!([]);
  answers[0]!(FILES);
  await Promise.all([first, second]);
  expect([tab['open'](), tab['files']()]).toEqual(['b', []]);
});

const REFUSED = 'Não deu para voltar a esta versão. O agente está trabalhando neste projeto.';

/** A versão "a" aberta, com a volta pedida. */
function asked() {
  const all = setup();
  void all.tab['toggle'](version('a'));
  all.tab['askRestore'](version('a'));
  const refuse = () => {
    all.error.set(REFUSED);
    all.settle();
    return [all.tab['refusal'](), all.error()];
  };
  return { ...all, refuse };
}

it('a volta recusada mostra o motivo na aba, junto do botão, e não no aviso flutuante', () => {
  expect(asked().refuse()).toEqual([REFUSED, null]);
});

it('uma versão nova vinda de fora durante a recusa não conta como volta feita', () => {
  const all = asked();
  all.versions.set([version('c'), version('b'), version('a')]);
  expect(all.refuse()).toEqual([REFUSED, null]);
  expect(all.tab['open']()).toBe('a');
});

it('a volta feita fecha a versão e deixa no aviso o erro da releitura', () => {
  const all = asked();
  all.restored.set(true);
  expect(all.refuse()).toEqual([null, REFUSED]);
  expect(all.tab['open']()).toBeNull();
});

it('a volta feita não fecha a versão aberta em outra etapa', () => {
  const all = asked();
  all.stage.set('ata');
  void all.tab['toggle'](version('a'));
  all.restored.set(true);
  all.settle();
  expect(all.tab['open']()).toBe('a');
});

it.each([
  ['foi a outra etapa', ({ stage }: ReturnType<typeof asked>) => stage.set('ata')],
  ['foi a outra etapa e voltou', ({ tab, stage }) => {
    stage.set('ata');
    tab['open']();
    stage.set('requisitos');
  }],
  ['abriu a mesma versão em outra etapa', ({ tab, stage }) => {
    stage.set('ata');
    void tab['toggle'](version('a'));
  }],
  ['fechou a versão', ({ tab }) => void tab['toggle'](version('a'))],
  ['escondeu a aba', ({ element }) => (element.offsetParent = null)],
] as [string, (all: ReturnType<typeof asked>) => void][])('quem %s durante a volta lê a recusa no aviso flutuante', (_what, leave) => {
  const all = asked();
  leave(all);
  expect(all.refuse()).toEqual([null, REFUSED]);
});

it('o motivo some ao tentar de novo, trocar de versão ou trocar de etapa', () => {
  const again = asked();
  again.refuse();
  again.tab['askRestore'](version('a'));
  expect(again.tab['refusal']()).toBeNull();

  const other = asked();
  other.refuse();
  void other.tab['toggle'](version('b'));
  expect(other.tab['refusal']()).toBeNull();

  const moved = asked();
  moved.refuse();
  moved.stage.set('ata');
  expect(moved.tab['refusal']()).toBeNull();
});

it.each([
  ['requisitos: requisitos via claude', 'Escrita pelo agente, com Claude Code'],
  ['requisitos: corrige à mão o que veio via claude', 'Corrige à mão o que veio via claude'],
  ['ata: ata via codex', 'Escrita pelo agente, com Codex'],
  ['requisitos: requisitos via outro', 'Requisitos via outro'],
  ['projeto: alterações feitas fora do Lintel', 'Alterações feitas fora do Lintel'],
  ['projeto: cria "Portal"', 'Cria "Portal"'],
  ['requisitos: tira RF-01 da mudança', 'Tira RF-01 da mudança'],
  ['arruma: dois-pontos de quem escreveu à mão', 'Arruma: dois-pontos de quem escreveu à mão'],
  ['requisitos: volta para a versão aaaaaaa', 'Volta para a versão 1'],
  ['requisitos: volta para a versão 3f2a91c', 'Volta para uma versão anterior'],
  ['requisitos: ', 'Requisitos: '],
])('a mensagem "%s" vira "%s"', (message, title) => {
  expect(describeVersion(message, [version('bbbbbbbbbb'), version('aaaaaaaaaa')])).toBe(title);
});

it('a aprovação da versão atual só vale com a etapa aprovada e já conferida', () => {
  const { tab, status, verification } = setup();
  expect([tab['approved'](), tab['outdated']()]).toEqual([true, false]);
  status.set('desatualizada');
  expect([tab['approved'](), tab['outdated']()]).toEqual([false, true]);
  status.set('esperando-voce');
  expect([tab['approved'](), tab['outdated']()]).toEqual([false, false]);
  for (const checking of ['checking', 'slow', 'failed'] as const)
    for (const stored of ['aprovada', 'desatualizada'] as const) {
      status.set(stored);
      verification.set(checking);
      expect([tab['approved'](), tab['outdated']()]).toEqual([false, false]);
    }
});
