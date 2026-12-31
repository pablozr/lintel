import '@angular/compiler';
import { effect, ElementRef, Injector, runInInjectionContext, signal } from '@angular/core';
import { expect, it, vi } from 'vitest';
import type { DiffFile, StageId, StageVersion } from '../../../shared/contracts';
import { LINTEL_API } from '../core/api';
import { Workspace } from '../core/workspace';
import { HistoryTab } from './history-tab';

vi.mock('@angular/core', async (original) => ({ ...await original<typeof import('@angular/core')>(), effect: vi.fn(), afterNextRender: vi.fn() }));

const version = (hash: string) => ({ hash, message: hash, date: '2026-12-20' }) as StageVersion;

function setup() {
  let resolve!: (files: DiffFile[]) => void;
  const diff = vi.fn(() => new Promise<DiffFile[]>((done) => (resolve = done)));
  const error = signal<string | null>(null);
  const injector = Injector.create({ providers: [
    { provide: LINTEL_API, useValue: { projects: { diff } } },
    { provide: Workspace, useValue: { run: (action: () => Promise<void>) => action(), error } },
    { provide: ElementRef, useValue: { nativeElement: {} } },
  ] });
  const tab = runInInjectionContext(injector, () => new HistoryTab());
  const stage = signal<StageId>('requisitos');
  Object.assign(tab, { projectId: signal('A'), stage, versions: signal([version('b'), version('a')]), busy: signal(false), loaded: signal(true) });
  const settle = vi.mocked(effect).mock.lastCall![0] as unknown as () => void;
  return { tab, stage, diff, error, settle, resolve: (files: DiffFile[]) => resolve(files) };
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

it('a volta recusada mostra o motivo na aba, junto do botão, e não no aviso flutuante', () => {
  const { tab, error, settle } = setup();
  tab['askRestore'](version('a'));
  error.set('Não deu para voltar a esta versão. O agente está trabalhando neste projeto.');
  settle();
  expect(tab['refusal']()).toBe('Não deu para voltar a esta versão. O agente está trabalhando neste projeto.');
  expect(error()).toBeNull();
});
