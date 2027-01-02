import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { draftsChannels, type LineDraft } from '../../../../shared/contracts';
import { folderGone, FsDraftStore } from '../adapters/fs-draft-store';
import { registerDraftsIpc } from '../drafts.ipc';
import type { DraftDeps } from '../ports/drafts';
import { dropOpenDrafts } from './drop-open-drafts';

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const SECRET = 'salário da Ana';
const draft = (id = A, text = SECRET): LineDraft => ({ id, projectId: 'p', meetingId: 'r1', from: { start: 1, end: 2, text: 'velha', speaker: 'mic' }, text, speaker: 'mic' });

let root: string;
let project: string;
let data: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'lintel-rascunho-'));
  project = join(root, 'projetos', 'portal');
  data = join(root, 'dados', 'rascunhos');
  mkdirSync(join(project, 'reunioes', 'r1'), { recursive: true });
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

/** Cada chamada é um app recém-aberto sobre o mesmo disco. */
function start(listed = true) {
  const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>();
  const deps: DraftDeps = { store: new FsDraftStore(data), projectDir: () => (listed ? project : null), gone: folderGone, open: new Set() };
  registerDraftsIpc({ handle: (channel, run) => void handlers.set(channel, run) }, deps);
  const call = (channel: string, ...args: unknown[]) => handlers.get(channel)!({}, ...args);
  return {
    deps,
    keep: (d: unknown) => call(draftsChannels.keep, d),
    drop: (id: unknown) => call(draftsChannels.drop, id),
    list: () => call(draftsChannels.list) as LineDraft[],
  };
}
const files = () => (existsSync(data) ? readdirSync(data) : []);

it('guardado, volta igual no app seguinte, e nada entra na pasta do projeto', () => {
  start().keep(draft());
  expect(start().list()).toEqual([draft()]);
  expect(readdirSync(join(project, 'reunioes', 'r1'))).toEqual([]);
});

it('apagar tira o texto do disco', () => {
  const app = start();
  app.keep(draft());
  app.drop(A);
  expect([files(), start().list()]).toEqual([[], []]);
});

it('a cópia deixada no meio por uma queda é limpa, e a versão inteira vale', () => {
  start().keep(draft());
  writeFileSync(join(data, `${A}.json.tmp`), '{"id":');
  writeFileSync(join(data, `${B}.json`), '\0\0\0');
  expect(start().list()).toEqual([draft()]);
  expect(files()).toEqual([`${A}.json`]);
});

it.each([
  ['a reunião', () => join(project, 'reunioes', 'r1'), true],
  ['a pasta do projeto', () => project, true],
  ['a pasta do projeto, já fora da lista', () => project, false],
])('apagar %s apaga o rascunho', (_, target, listed) => {
  start().keep(draft());
  rmSync(target(), { recursive: true });
  expect(start(listed).list()).toEqual([]);
  expect(files()).toEqual([]);
});

it('com o disco do projeto desligado, o rascunho espera por ele', () => {
  start().keep(draft());
  rmSync(join(root, 'projetos'), { recursive: true });
  expect([start().list(), files().length]).toEqual([[], 1]);
});

it('a gravação atrasada de uma reunião apagada não cria arquivo', () => {
  const app = start();
  rmSync(join(project, 'reunioes', 'r1'), { recursive: true });
  app.keep(draft());
  expect(files()).toEqual([]);
});

it('"Descartar e fechar" apaga só o que esta tela editava', () => {
  start().keep(draft(A));
  const app = start();
  app.keep(draft(B));
  dropOpenDrafts(app.deps);
  expect(start().list().map((d) => d.id)).toEqual([A]);
});

it('ao fechar, um arquivo preso não derruba o app nem leva o texto ao log', () => {
  const app = start();
  app.keep(draft());
  app.deps.store.remove = () => {
    throw Object.assign(new Error(SECRET), { code: 'EBUSY' });
  };
  const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  dropOpenDrafts(app.deps);
  expect(JSON.stringify(log.mock.calls)).not.toContain(SECRET);
  log.mockRestore();
});

it.each([
  ['id que sai da pasta', { ...draft(), id: '../../settings' }],
  ['reunião que sai do projeto', { ...draft(), meetingId: '..' }],
  ['texto longo demais', { ...draft(), text: SECRET.repeat(10_000) }],
  ['sem o tempo da fala', { ...draft(), from: { text: SECRET, speaker: 'mic' } }],
  ['nada', null],
])('recusa %s sem repetir o texto no erro', (_, bad) => {
  let message = '';
  try {
    start().keep(bad);
  } catch (error) {
    message = String(error);
  }
  expect(message).not.toBe('');
  expect(message).not.toContain(SECRET);
  expect(files()).toEqual([]);
});

it.each([['a fala apagada até o fim', ''], ['a fala longa sendo encurtada', 'a'.repeat(6000)]])('guarda %s', (_, text) => {
  start().keep(draft(A, text));
  expect(start().list()[0]?.text).toBe(text);
});

it('a falha ao gravar mantém a versão anterior', () => {
  const app = start();
  app.keep(draft(A, 'primeira'));
  mkdirSync(join(data, `${A}.json.tmp`));
  expect(() => app.keep(draft(A, 'segunda'))).toThrow();
  expect(JSON.parse(readFileSync(join(data, `${A}.json`), 'utf8')).text).toBe('primeira');
});
