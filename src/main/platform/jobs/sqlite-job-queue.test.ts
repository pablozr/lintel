import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openDatabase, type Database } from '../db';
import { migrations } from '../db/migrations';
import { COUNT_JOB, countJob } from './count-job';
import type { JobHandler } from './job-queue';
import { MAX_ATTEMPTS, SqliteJobQueue } from './sqlite-job-queue';

let dir: string;
const open: Database[] = [];

function openQueue(handlers: Record<string, JobHandler<never, never>>) {
  const db = openDatabase(join(dir, 'lintel.sqlite'));
  open.push(db);
  return new SqliteJobQueue(db, handlers);
}

async function until(check: () => boolean) {
  const started = Date.now();
  while (!check()) {
    if (Date.now() - started > 5000) throw new Error('tempo esgotado');
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
}

beforeEach(() => (dir = mkdtempSync(join(tmpdir(), 'lintel-jobs-'))));
afterEach(() => {
  open.splice(0).forEach((db) => db.close());
  rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
});

describe('SqliteJobQueue', () => {
  it.each([0, 1, 2, 3, 4])('não perde a entrada durante o encerramento da fila (%i microtarefas)', async (turns) => {
    const queue = openQueue({ imediato: async () => {} });
    queue.resume();
    const first = queue.enqueue('imediato', {});
    for (let i = 0; i < turns; i++) await Promise.resolve();
    const second = queue.enqueue('imediato', {});
    await queue.idle();
    expect([first, second].map((id) => queue.get(id)?.state)).toEqual(['pronto', 'pronto']);
  });

  it('migra a fila existente e busca a última transcrição sem varredura nem ordenação temporária', () => {
    const file = join(dir, 'lintel.sqlite');
    const old = openDatabase(file, migrations.slice(0, 4));
    const insert = old.prepare(`INSERT INTO jobs (id, type, input, state, created_at, updated_at)
      VALUES (?, ?, ?, 'pronto', ?, ?)`);
    const match = { projectDir: 'C:/ação', meetingId: 'a' };
    const input = JSON.stringify(match);
    insert.run('z', 'transcricao', input, '2', '3');
    insert.run('a', 'transcricao', input, '2', '2');
    insert.run('anterior', 'transcricao', input, '1', '4');
    insert.run('outra', 'transcricao', JSON.stringify({ ...match, projectDir: 'D:/b' }), '3', '3');
    insert.run('agente', 'agente', input, '4', '4');
    insert.run('nulo', 'outro', 'null', '5', '5');
    insert.run('lista', 'outro', '[1,2]', '6', '6');
    insert.run('legado', 'transcricao', "{projectDir:'C:/ação', meetingId:'c'}", '7', '7');
    insert.run('truncado', 'transcricao', '{"projectDir":', '8', '8');
    old.exec(`UPDATE jobs SET state = 'pausado', checkpoint = '{"done":3}' WHERE id = 'a'`);
    const snapshot = 'SELECT rowid, * FROM jobs ORDER BY rowid';
    const before = old.prepare(snapshot).all();
    old.close();

    const db = openDatabase(file);
    open.push(db);
    expect(db.prepare(snapshot).all()).toEqual(before);
    expect(db.prepare('PRAGMA integrity_check').get()).toEqual({ integrity_check: 'ok' });
    const queue = new SqliteJobQueue(db, {});
    const prepare = vi.spyOn(db, 'prepare');
    expect(queue.latest('transcricao', match)).toMatchObject({ id: 'a', state: 'pausado', checkpoint: { done: 3 } });
    const sql = prepare.mock.calls[0]![0];
    prepare.mockRestore();
    const plan = db.prepare(`EXPLAIN QUERY PLAN ${sql}`).all('transcricao', match.projectDir, match.meetingId);
    expect(plan.map((row) => row['detail'])).toEqual([
      expect.stringMatching(/SEARCH jobs USING INDEX jobs_transcricao_reuniao/),
    ]);
    expect(queue.latest('transcricao', { ...match, meetingId: 'b' })).toBeNull();
    expect(queue.latest('transcricao', { ...match, meetingId: 'c' })?.id).toBe('legado');
    expect(queue.latest('transcricao', {})?.id).toBe('truncado');
    expect(queue.latest('agente', match)?.id).toBe('agente');
    expect(queue.latest('outro', {})?.id).toBe('lista');
  });

  it('duas filas no mesmo banco: cada uma roda só os tipos dela, ao mesmo tempo', async () => {
    const db = openDatabase(join(dir, 'lintel.sqlite'));
    open.push(db);
    let release!: () => void;
    const blocked = new Promise<void>((resolve) => (release = resolve));
    const agents = new SqliteJobQueue(db, { lento: () => blocked });
    const transcripts = new SqliteJobQueue(db, { [COUNT_JOB]: countJob() });
    const slow = agents.enqueue('lento', null);
    const first = transcripts.enqueue(COUNT_JOB, { total: 2, stepMs: 1, meetingId: 'a' });
    const second = transcripts.enqueue(COUNT_JOB, { total: 2, stepMs: 1, meetingId: 'a' });
    await transcripts.idle();
    expect(transcripts.get(first)?.state).toBe('pronto');
    expect(agents.get(slow)?.state).toBe('rodando');
    expect(transcripts.latest(COUNT_JOB, { meetingId: 'a' })?.id).toBe(second);
    expect(transcripts.latest(COUNT_JOB, { meetingId: 'b' })).toBeNull();
    expect(() => transcripts.latest(COUNT_JOB, { "x') OR 1=1 --": 'a' })).toThrow('inválido');
    release();
    await agents.idle();
  });

  it('mostra só a etapa salva do job ativo sem alterar a retomada nem outro job', async () => {
    let advance!: () => void;
    let finish!: () => void;
    const transcricao: JobHandler = async (_, ctx) => {
      const checkpoint = { stage: 'trechos', words: ['oi'] };
      ctx.save(checkpoint, 0.5);
      checkpoint.stage = 'falantes';
      await new Promise<void>((resolve) => { advance = resolve; });
      ctx.save(checkpoint, 0.9);
      await new Promise<void>((resolve) => { finish = resolve; });
    };
    const queue = openQueue({ transcricao });
    const match = { meetingId: 'a' };
    const status = () => queue.latestStatus('transcricao', match, 'stage');
    const id = queue.enqueue('transcricao', match);
    expect(status()?.checkpoint).toEqual({ stage: 'trechos' });
    const observer = openQueue({});
    expect(observer.latestStatus('transcricao', match, 'stage')?.checkpoint).toEqual({ stage: 'trechos', words: ['oi'] });
    expect(queue.latestStatus('transcricao', match)?.checkpoint).toEqual({ stage: 'trechos', words: ['oi'] });
    expect(queue.get(id)?.checkpoint).toEqual({ stage: 'trechos', words: ['oi'] });
    expect(queue.latestStatus('transcricao', { meetingId: 'b' }, 'stage')).toBeNull();
    advance();
    await until(() => status()?.progress === 0.9);
    expect(status()?.checkpoint).toEqual({ stage: 'falantes' });
    finish();
    await queue.idle();
    expect(status()?.checkpoint).toBeNull();
    expect(queue.get(id)?.checkpoint).toEqual({ stage: 'falantes', words: ['oi'] });
  });

  it('consulta o checkpoint só enquanto roda e mantém a leitura completa para a retomada', async () => {
    const queue = openQueue({ [COUNT_JOB]: countJob() });
    const match = { projectDir: "C:/d'água", meetingId: 'a' };
    const status = () => queue.latestStatus(COUNT_JOB, match);
    expect(status()).toBeNull();
    const id = queue.enqueue(COUNT_JOB, { ...match, total: 10, stepMs: 5 });
    await until(() => queue.get(id)!.progress > 0);
    expect(status()).toMatchObject({ state: 'rodando', checkpoint: queue.get(id)!.checkpoint });
    await queue.pause();
    expect(status()).toMatchObject({ state: 'pausado', checkpoint: null });
    expect(queue.latest(COUNT_JOB, match)?.checkpoint).toEqual(queue.get(id)?.checkpoint);
    const resumed = openQueue({ [COUNT_JOB]: countJob() });
    resumed.resume();
    await resumed.idle();
    const { checkpoint, ...summary } = queue.get(id)!;
    expect(checkpoint).toEqual({ done: 10 });
    expect(queue.list()).toEqual([summary]);
    expect(status()).toEqual({ id, state: 'pronto', progress: 1, error: null, checkpoint: null });
    expect(queue.latest(COUNT_JOB, match)).toEqual(queue.get(id));
  });

  it('roda o job até o fim', async () => {
    const queue = openQueue({ [COUNT_JOB]: countJob() });
    const id = queue.enqueue(COUNT_JOB, { total: 3, stepMs: 1 });
    await queue.idle();
    expect(queue.get(id)).toMatchObject({ state: 'pronto', progress: 1, checkpoint: { done: 3 } });
  });

  it('retoma do checkpoint quando o app cai no meio', async () => {
    const before: number[] = [];
    const first = openQueue({ [COUNT_JOB]: countJob((step) => before.push(step)) });
    const id = first.enqueue(COUNT_JOB, { total: 10, stepMs: 5 });
    await until(() => before.length >= 3);
    await first.discard();
    const saved = first.get(id)!;
    expect(saved.state).toBe('rodando');

    const after: number[] = [];
    const second = openQueue({ [COUNT_JOB]: countJob((step) => after.push(step)) });
    second.resume();
    await second.idle();

    const done = (saved.checkpoint as { done: number }).done;
    expect(after[0]).toBe(done + 1);
    expect(second.get(id)).toMatchObject({ state: 'pronto', checkpoint: { done: 10 } });
  });

  it('"continuar depois" pausa com o checkpoint e retoma ao abrir', async () => {
    const steps: number[] = [];
    const first = openQueue({ [COUNT_JOB]: countJob((step) => steps.push(step)) });
    const id = first.enqueue(COUNT_JOB, { total: 10, stepMs: 5 });
    await until(() => steps.length >= 2);
    await first.pause();
    expect(first.get(id)?.state).toBe('pausado');

    const second = openQueue({ [COUNT_JOB]: countJob() });
    second.resume();
    await second.idle();
    expect(second.get(id)?.state).toBe('pronto');
  });

  it('"cancelar" deixa o job como falhou, e tentar de novo o roda', async () => {
    const steps: number[] = [];
    const first = openQueue({ [COUNT_JOB]: countJob((step) => steps.push(step)) });
    const id = first.enqueue(COUNT_JOB, { total: 10, stepMs: 5 });
    await until(() => steps.length >= 1);
    await first.cancel();
    expect(first.get(id)).toMatchObject({ state: 'falhou', error: 'Cancelado ao fechar o app.' });
    expect(first.latestStatus(COUNT_JOB, {})).toMatchObject({
      id,
      state: 'falhou',
      error: 'Cancelado ao fechar o app.',
      checkpoint: null,
    });

    const second = openQueue({ [COUNT_JOB]: countJob() });
    second.resume();
    expect(second.get(id)?.state).toBe('falhou');
    second.retry(id);
    await second.idle();
    expect(second.get(id)?.state).toBe('pronto');
  });

  it(`fica falhou depois de ${MAX_ATTEMPTS} falhas seguidas`, async () => {
    let calls = 0;
    const queue = openQueue({
      quebra: async () => {
        calls++;
        throw new Error('sem rede');
      },
    });
    const id = queue.enqueue('quebra', {});
    await queue.idle();
    expect(calls).toBe(MAX_ATTEMPTS);
    expect(queue.get(id)).toMatchObject({ state: 'falhou', error: 'sem rede' });
  });
});
