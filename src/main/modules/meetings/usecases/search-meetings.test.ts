import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SearchInput, TranscriptSpeaker } from '../../../../shared/contracts';
import { openDatabase, type Database } from '../../../platform/db';
import { FakeDiarizer } from '../adapters/fake-diarizer';
import { FsMeetingFiles } from '../adapters/fs-meeting-files';
import { fsMeetingSignature } from '../adapters/fs-meeting-signature';
import { MemoryVoiceStore } from '../adapters/memory-voice-store';
import { SqliteSearchIndex } from '../adapters/sqlite-search-index';
import { transcriptJson } from '../domain/transcript';
import type { MeetingsDeps } from '../ports';
import type { SearchDeps, SearchProject } from '../ports/search';
import { correctLine } from './correct-line';
import { nameSpeakers } from './name-speakers';
import { searchMeetings } from './search-meetings';

let root: string;
let db: Database;
let projects: SearchProject[];
let deps: SearchDeps;

type Said = [speaker: TranscriptSpeaker, text: string];

function project(id: string, name: string, archived = false): string {
  const dir = join(root, id);
  projects.push({ id, name, dir, archived });
  return dir;
}

/** Uma fala a cada 10 s, como o app grava. */
function meeting(dir: string, id: string, startedAt: string, said: Said[], names: Record<string, string> = {}): string {
  const folder = join(dir, 'reunioes', id);
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, 'meta.yaml'), `id: ${id}\nmode: online\nstartedAt: ${startedAt}\n`);
  const segments = said.map(([speaker, text], i) => ({
    startMs: i * 10_000 + 250,
    endMs: i * 10_000 + 8_000,
    speaker,
    track: 'sistema' as const,
    text,
    words: [],
  }));
  writeFileSync(join(folder, 'transcricao.json'), transcriptJson({ model: 'teste', segments, names }));
  return folder;
}

const search = (input: Partial<SearchInput>) => searchMeetings(deps, { text: '', speaker: null, from: null, to: null, ...input });
const texts = async (input: Partial<SearchInput>) => (await search(input)).hits.map((h) => h.text);

/** O que as telas de correção e de nomes precisam, sobre as mesmas pastas. */
const meetingsDeps = () =>
  ({
    files: new FsMeetingFiles(),
    git: { commit: async () => undefined, retry: async () => false },
    projectDir: (id: string) => projects.find((p) => p.id === id)!.dir,
    voices: new MemoryVoiceStore(),
    diarizer: new FakeDiarizer(),
    clock: { now: () => new Date() },
  }) as unknown as MeetingsDeps;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'lintel-busca-'));
  db = openDatabase(':memory:');
  projects = [];
  deps = {
    files: new FsMeetingFiles(),
    signature: fsMeetingSignature,
    index: new SqliteSearchIndex(db),
    projects: () => projects,
  };
});

afterEach(() => {
  db.close();
  rmSync(root, { recursive: true, force: true });
});

describe('searchMeetings', () => {
  beforeEach(() => {
    const portal = project('portal', 'Portal');
    const loja = project('loja', 'Loja', true);
    meeting(portal, '2026-03-05-1000', '2026-03-05T10:00:00', [
      ['sistema:0', 'Podemos dar um Desconto de dez por cento.'],
      ['sistema:1', 'A integração fica para abril.'],
    ], { 'sistema:0': 'Ana', 'sistema:1': 'Bruno' });
    meeting(loja, '2026-04-02-1000', '2026-04-02T10:00:00', [['outros', 'Sem descontos neste trimestre.']]);
  });

  it('acha em qualquer projeto, a mais recente antes, com o que a tela precisa para abrir a fala', async () => {
    const { hits, more } = await search({ text: 'desconto' });
    expect(more).toBe(false);
    expect(hits).toMatchObject([
      { projectId: 'loja', projectName: 'Loja', archived: true, meetingId: '2026-04-02-1000', speaker: 'Outros', start: 0.25 },
      { projectId: 'portal', projectName: 'Portal', archived: false, meetingId: '2026-03-05-1000', speaker: 'Ana', start: 0.25 },
    ]);
    expect(hits[1]!.startedAt).toBe(new Date('2026-03-05T10:00:00').toISOString());
  });

  it('ignora acento e maiúscula', async () => {
    expect(await texts({ text: 'INTEGRACAO' })).toEqual(['A integração fica para abril.']);
    expect(await texts({ text: 'íntegração' })).toHaveLength(1);
  });

  it('exige todas as palavras, em qualquer ordem', async () => {
    expect(await texts({ text: 'cento desconto' })).toHaveLength(1);
    expect(await texts({ text: 'cento abril' })).toEqual([]);
  });

  it('filtra por falante e por período, com ou sem palavra', async () => {
    expect(await texts({ text: 'desconto', speaker: 'Ana' })).toEqual(['Podemos dar um Desconto de dez por cento.']);
    expect(await texts({ speaker: 'Bruno' })).toEqual(['A integração fica para abril.']);
    expect(await texts({ text: 'desconto', from: '2026-03-01', to: '2026-03-31' })).toHaveLength(1);
    // O dia do "até" entra inteiro.
    expect(await texts({ text: 'desconto', from: '2026-04-02', to: '2026-04-02' })).toEqual(['Sem descontos neste trimestre.']);
    expect(await texts({ to: '2026-03-04' })).toEqual([]);
    expect((await search({})).speakers).toEqual(['Ana', 'Bruno', 'Outros']);
  });

  it('sem palavra nem filtro não devolve falas', async () => {
    expect(await texts({ text: '   ' })).toEqual([]);
  });

  it('trata o que foi digitado como dado, sem erro de sintaxe do FTS5', async () => {
    for (const text of ['"', '""', '*', '-', ':', '(', ')', '^', 'AND', 'OR', 'NEAR(', 'NEAR/3', 'a:b', 'desconto"', '-desconto', 'desc*', "'; DROP TABLE search_lines; --", '\0'])
      await expect(search({ text }), text).resolves.toBeDefined();
    expect(await texts({ text: '"desconto' })).toHaveLength(2);
    expect(await texts({ text: 'desconto OR abril' })).toEqual([]);
    expect(await texts({ text: '* - :' })).toEqual([]);
  });

  it('avisa quando há mais falas do que mostra', async () => {
    meeting(projects[0]!.dir, '2026-05-01-1000', '2026-05-01T10:00:00', Array.from({ length: 60 }, () => ['voce', 'Desconto de novo.'] as Said));
    const { hits, more } = await search({ text: 'desconto' });
    expect(hits).toHaveLength(50);
    expect(more).toBe(true);
    expect(hits[0]!.start).toBe(0.25);
  });

  it('pula a transcrição estragada e volta a ler quando ela é consertada', async () => {
    const folder = meeting(projects[0]!.dir, '2026-05-01-1000', '2026-05-01T10:00:00', [['voce', 'Desconto quebrado.']]);
    writeFileSync(join(folder, 'transcricao.json'), '{"segmentos": [');
    expect(await texts({ text: 'desconto' })).toHaveLength(2);
    meeting(projects[0]!.dir, '2026-05-01-1000', '2026-05-01T10:00:00', [['voce', 'Desconto consertado.']]);
    expect(await texts({ text: 'consertado' })).toEqual(['Desconto consertado.']);
  });

  it('reflete a fala corrigida e o falante renomeado', async () => {
    expect(await texts({ text: 'integração' })).toHaveLength(1);
    await correctLine(meetingsDeps(), {
      projectId: 'portal',
      meetingId: '2026-03-05-1000',
      line: 1,
      current: 'A integração fica para abril.',
      text: 'A migração fica para maio.',
      speaker: 'sistema:1',
    });
    await nameSpeakers(meetingsDeps(), { projectId: 'portal', meetingId: '2026-03-05-1000', names: { 'sistema:0': 'Mariana' } });
    expect(await texts({ text: 'integração' })).toEqual([]);
    expect(await texts({ text: 'maio' })).toEqual(['A migração fica para maio.']);
    expect(await texts({ speaker: 'Mariana' })).toEqual(['Podemos dar um Desconto de dez por cento.']);
    expect((await search({})).speakers).toEqual(['Bruno', 'Mariana', 'Outros']);
  });

  it('acompanha reunião nova, reunião apagada e projeto que sumiu', async () => {
    expect(await texts({ text: 'desconto' })).toHaveLength(2);
    meeting(projects[0]!.dir, '2026-05-01-1000', '2026-05-01T10:00:00', [['voce', 'Desconto novo.']]);
    expect(await texts({ text: 'desconto' })).toHaveLength(3);
    rmSync(join(projects[0]!.dir, 'reunioes', '2026-05-01-1000'), { recursive: true });
    expect(await texts({ text: 'desconto' })).toHaveLength(2);
    rmSync(projects[1]!.dir, { recursive: true });
    expect(await texts({ text: 'desconto' })).toHaveLength(1);
    projects = [];
    expect(await search({ text: 'desconto' })).toEqual({ hits: [], more: false, speakers: [] });
  });

  it('dá o mesmo resultado depois de reindexar do zero', async () => {
    const before = await search({ text: 'desconto' });
    db.close();
    db = openDatabase(':memory:');
    deps = { ...deps, index: new SqliteSearchIndex(db) };
    expect(await search({ text: 'desconto' })).toEqual(before);
  });

  it('zera no arquivo do banco o texto da reunião apagada', async () => {
    const file = join(root, 'lintel.sqlite');
    db.close();
    db = openDatabase(file);
    deps = { ...deps, index: new SqliteSearchIndex(db) };
    const said = Array.from({ length: 300 }, (_, i) => ['voce', `Segredinho ${i} do cliente.`] as Said);
    const folder = meeting(projects[0]!.dir, '2026-05-01-1000', '2026-05-01T10:00:00', said);
    const onDisk = () =>
      [file, `${file}-wal`].some((path) => existsSync(path) && readFileSync(path, 'latin1').toLowerCase().includes('segredinho'));
    expect(await texts({ text: 'segredinho' })).toHaveLength(50);
    expect(onDisk()).toBe(true);
    rmSync(folder, { recursive: true });
    expect(await texts({ text: 'segredinho' })).toEqual([]);
    expect(onDisk()).toBe(false);
  });

  it('zera no arquivo do banco o texto antigo da fala corrigida, com um checkpoint só', async () => {
    const file = join(root, 'lintel.sqlite');
    db.close();
    db = openDatabase(file);
    deps = { ...deps, index: new SqliteSearchIndex(db) };
    const said: Said[] = [['voce', 'Segredinho do cliente.']];
    meeting(projects[0]!.dir, '2026-05-01-1000', '2026-05-01T10:00:00', said);
    meeting(projects[0]!.dir, '2026-05-02-1000', '2026-05-02T10:00:00', said);
    const onDisk = () =>
      [file, `${file}-wal`].some((path) => existsSync(path) && readFileSync(path, 'latin1').toLowerCase().includes('segredinho'));
    await search({});
    const prepare = vi.spyOn(db, 'prepare');
    const checkpoints = () => prepare.mock.calls.filter(([sql]) => sql.includes('wal_checkpoint')).length;
    expect(await texts({ text: 'segredinho' })).toHaveLength(2);
    expect(checkpoints()).toBe(0);
    for (const id of ['2026-05-01-1000', '2026-05-02-1000'])
      meeting(projects[0]!.dir, id, `${id.slice(0, 10)}T10:00:00`, [['voce', 'Nada a declarar aqui.']]);
    expect(await texts({ text: 'declarar' })).toHaveLength(2);
    expect(onDisk()).toBe(false);
    expect(checkpoints()).toBe(1);
    await search({ text: 'declarar' });
    expect(checkpoints()).toBe(1);
  });

  it('a primeira limpeza depois de abrir zera o texto que uma queda deixou no diário de escrita', async () => {
    const file = join(root, 'lintel.sqlite');
    db.close();
    db = openDatabase(file);
    const key = { projectId: 'a', meetingId: '2026-05-01-1000' };
    const index = new SqliteSearchIndex(db);
    index.replace({ ...key, signature: '1' }, { startedAt: '2026-05-01T10:00:00', lines: [{ speaker: 'Você', startMs: 0, text: 'Segredinho.' }] });
    index.remove(key);
    const onDisk = () => readFileSync(`${file}-wal`, 'latin1').toLowerCase().includes('segredinho');
    expect(onDisk()).toBe(true);
    new SqliteSearchIndex(db).flush();
    expect(onDisk()).toBe(false);
  });

  it('um leitor de fora só adia a limpeza do diário de escrita', async () => {
    const file = join(root, 'lintel.sqlite');
    db.close();
    db = openDatabase(file);
    deps = { ...deps, index: new SqliteSearchIndex(db) };
    const id = '2026-05-01-1000';
    const folder = meeting(projects[0]!.dir, id, '2026-05-01T10:00:00', [['voce', 'Segredinho.']]);
    await search({ text: 'segredinho' });
    const reader = openDatabase(file);
    reader.exec('BEGIN');
    reader.prepare('SELECT count(*) FROM search_lines').get();
    rmSync(folder, { recursive: true });
    expect(await texts({ text: 'segredinho' })).toEqual([]);
    reader.exec('COMMIT');
    reader.close();
    await search({ text: 'nada' });
    expect([file, `${file}-wal`].some((path) => readFileSync(path, 'latin1').toLowerCase().includes('segredinho'))).toBe(false);
  });

  it('a limpeza que falha, com o disco cheio, não impede o app de abrir nem a busca', async () => {
    const failing = (sql: string) => {
      if (sql.includes('wal_checkpoint')) throw new Error('database or disk is full');
    };
    const { exec, prepare } = db;
    vi.spyOn(db, 'exec').mockImplementation((sql) => (failing(sql), exec.call(db, sql)));
    vi.spyOn(db, 'prepare').mockImplementation((sql) => (failing(sql), prepare.call(db, sql)));
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    deps = { ...deps, index: new SqliteSearchIndex(db) };
    expect(await texts({ text: 'desconto' })).toHaveLength(2);
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });

  it('acha acento decomposto e termo com pontuação', async () => {
    meeting(projects[0]!.dir, '2026-05-01-1000', '2026-05-01T10:00:00', [['voce', `R$ 1.500,00 pela ${'migração'.normalize('NFD')} do e-mail.`]]);
    for (const text of ['migração', '1.500,00', 'e-mail']) expect(await texts({ text }), text).toHaveLength(1);
  });

  it('não duplica falas com buscas ao mesmo tempo', async () => {
    const [a, b] = await Promise.all([search({ text: 'desconto' }), search({ text: 'desconto' })]);
    expect(a.hits).toHaveLength(2);
    expect(b.hits).toHaveLength(2);
  });
});
