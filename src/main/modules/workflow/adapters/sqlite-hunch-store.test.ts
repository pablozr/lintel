import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { openDatabase, type Database } from '../../../platform/db';
import { migrations } from '../../../platform/db/migrations';
import { SqliteHunchStore } from './sqlite-hunch-store';

let dir: string;
let file: string;
let db: Database;

const seed = (target: Database) =>
  target.exec(`INSERT INTO projects (id, name, dir, created_at) VALUES ('p1', 'A', 'C:/a', 'x'), ('p2', 'B', 'C:/b', 'x')`);
const addRun = (id: string, project: string) => {
  db.prepare("INSERT INTO sessions (id, project_id, stage, provider, created_at) VALUES (?, ?, 'arquitetura', 'claude', 'x')").run(`s-${id}`, project);
  db.prepare(
    "INSERT INTO runs (id, project_id, session_id, stage, provider, skill, request, state, created_at, updated_at) VALUES (?, ?, ?, 'arquitetura', 'claude', 'arquiteto', 'x', 'rodando', 'x', 'x')",
  ).run(id, project, `s-${id}`);
};
/** O texto em qualquer arquivo do banco, com o WAL. */
const onDisk = (text: string) => readdirSync(dir).some((name) => readFileSync(join(dir, name)).includes(text));

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'lintel-hunch-'));
  file = join(dir, 'lintel.sqlite');
  db = openDatabase(file);
  seed(db);
});
afterEach(() => {
  db.close();
  rmSync(dir, { recursive: true, force: true });
});

const hunch = { question: 'Onde roda?', options: ['Na empresa', 'Na nuvem'] };

it('marca a geração uma vez só e guarda por projeto', () => {
  addRun('r1', 'p1');
  addRun('r2', 'p2');
  const store = new SqliteHunchStore(db);
  expect(store.questions('r1')).toBeNull();
  expect([store.claim('r1', 'p1'), store.claim('r1', 'p1'), store.claim('r2', 'p2')]).toEqual([true, false, true]);
  store.save('r1', [{ ...hunch, answer: 'Na nuvem' }, { ...hunch, question: 'E se cair?', answer: null }, { ...hunch, question: 'Aberta?' }]);
  expect(store.answered('p1')).toEqual([{ ...hunch, answer: 'Na nuvem' }]);
  expect(store.answered('p2')).toEqual([]);
});

it('apagar tira o texto também do arquivo, mas não volta a perguntar nem esquece o silêncio', () => {
  addRun('r1', 'p1');
  const store = new SqliteHunchStore(db);
  store.claim('r1', 'p1');
  store.save('r1', [{ ...hunch, answer: 'palpite-que-precisa-sumir' }]);
  store.mute('p1');
  expect(onDisk('palpite-que-precisa-sumir')).toBe(true);
  expect(store.clear()).toBe(true);
  expect(onDisk('palpite-que-precisa-sumir')).toBe(false);
  expect([store.answered('p1'), store.claim('r1', 'p1'), store.muted('p1')]).toEqual([[], false, true]);
  store.unmuteAll();
  expect(store.muted('p1')).toBe(false);
});

it('apagar também tira as versões antigas da linha, que o SQLite move ao regravar', () => {
  const store = new SqliteHunchStore(db);
  for (let i = 0; i < 12; i++) {
    addRun(`r${i}`, 'p1');
    store.claim(`r${i}`, 'p1');
    store.save(`r${i}`, [{ ...hunch, answer: `palpite-que-precisa-sumir ${'x'.repeat(700)}` }]);
    store.save(`r${i}`, [{ ...hunch, answer: 'palpite-que-precisa-sumir' }]);
    store.save(`r${i}`, [{ ...hunch, answer: 'outro' }]);
  }
  expect(store.clear()).toBe(true);
  expect(onDisk('palpite-que-precisa-sumir')).toBe(false);
});

it('apagar limpa o arquivo mesmo com o servidor MCP com o banco aberto', () => {
  addRun('r1', 'p1');
  const store = new SqliteHunchStore(db);
  store.claim('r1', 'p1');
  store.save('r1', [{ ...hunch, answer: 'palpite-que-precisa-sumir' }]);
  const reader = openDatabase(file);
  expect(new SqliteHunchStore(reader).answered('p1')).toHaveLength(1);
  store.clear();
  expect(onDisk('palpite-que-precisa-sumir')).toBe(false);
  reader.close();
});

it('com outro programa no meio de uma leitura, diz que sobrou texto; tentar de novo depois limpa', () => {
  addRun('r1', 'p1');
  const store = new SqliteHunchStore(db);
  store.claim('r1', 'p1');
  store.save('r1', [{ ...hunch, answer: 'palpite-que-precisa-sumir' }]);
  const reader = openDatabase(file);
  reader.exec('BEGIN; SELECT count(*) FROM hunch_rounds');
  expect(store.clear()).toBe(false);
  expect(store.answered('p1')).toEqual([]);
  expect(onDisk('palpite-que-precisa-sumir')).toBe(true);
  reader.exec('COMMIT');
  expect(store.clear()).toBe(true);
  expect(onDisk('palpite-que-precisa-sumir')).toBe(false);
  reader.close();
});

it('o projeto apagado leva os palpites dele', () => {
  addRun('r1', 'p1');
  const store = new SqliteHunchStore(db);
  store.claim('r1', 'p1');
  store.mute('p1');
  db.exec("DELETE FROM projects WHERE id = 'p1'");
  expect([store.questions('r1'), store.muted('p1')]).toEqual([null, false]);
});

it('o banco de uma versão anterior abre, mantém o que tinha e ganha os palpites', () => {
  const old = join(dir, 'antigo.sqlite');
  const before = migrations.findIndex((sql) => sql.includes('hunch_rounds'));
  const previous = openDatabase(old, migrations.slice(0, before));
  seed(previous);
  previous.close();
  const now = openDatabase(old);
  expect(now.prepare('SELECT count(*) AS n FROM projects').get()).toEqual({ n: 2 });
  expect(new SqliteHunchStore(now).answered('p1')).toEqual([]);
  now.close();
});
