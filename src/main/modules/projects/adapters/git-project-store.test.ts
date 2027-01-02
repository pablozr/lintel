import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { simpleGit } from 'simple-git';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openDatabase, type Database } from '../../../platform/db';
import { GitRepo } from '../../../platform/git';
import { initialStageStatuses, type ProjectMeta } from '../domain/project';
import type { ProjectsDeps } from '../ports';
import { approveStage } from '../usecases/approve-stage';
import { createProject } from '../usecases/create-project';
import { diffStageVersion } from '../usecases/diff-stage-version';
import { listProjects } from '../usecases/list-projects';
import { listStageHistory } from '../usecases/list-stage-history';
import { openProject } from '../usecases/open-project';
import { rebuildIndex } from '../usecases/rebuild-index';
import { renameProject } from '../usecases/rename-project';
import { getRedaction } from '../usecases/get-redaction';
import { getVocabulary } from '../usecases/get-vocabulary';
import { setAudioRetention } from '../usecases/set-audio-retention';
import { setRedaction } from '../usecases/set-redaction';
import { setVocabulary } from '../usecases/set-vocabulary';
import { FsProjectBackup } from './fs-project-backup';
import { GitProjectStore } from './git-project-store';
import { SqliteProjectIndex } from './sqlite-project-index';

let root: string;
let db: Database;
const store = new GitProjectStore();
const meta: ProjectMeta = { id: 'p1', name: 'Portal do Cliente', createdAt: '2026-12-17T10:00:00.000Z', archived: false };

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'lintel-store-'));
  db = openDatabase(':memory:');
});
afterEach(async () => {
  db.close();
  await rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
});

it('detecta os mesmos documentos do painel, inclusive em extras e no limite de tamanho', async () => {
  const paths = ['roadmap', 'adr', 'AGENTS.md'];
  const check = async (expected: boolean) => {
    expect(await store.hasDocument(root, paths)).toBe(expected);
    expect((await store.documents(root, paths)).length > 0).toBe(expected);
  };
  await check(false);
  mkdirSync(join(root, 'roadmap'));
  writeFileSync(join(root, 'roadmap', 'notas.yaml'), 'teste');
  writeFileSync(join(root, 'roadmap', 'grande.md'), Buffer.alloc(1024 * 1024 + 1));
  await check(false);
  writeFileSync(join(root, 'AGENTS.md'), '');
  await check(true);
  rmSync(join(root, 'AGENTS.md'));
  mkdirSync(join(root, 'adr', 'grupo'), { recursive: true });
  writeFileSync(join(root, 'adr', 'grupo', 'item.md'), Buffer.alloc(1024 * 1024));
  await check(true);
});

function projectDeps(overrides: Partial<ProjectsDeps> = {}): ProjectsDeps {
  return {
    store,
    index: new SqliteProjectIndex(db),
    roots: { defaultRoot: () => root, known: () => [], remember: () => {} },
    clock: { now: () => new Date().toISOString() },
    ids: { newId: () => 'p1' },
    backup: new FsProjectBackup(),
    busy: async () => null,
    agentActive: () => false,
    ...overrides,
  };
}

describe('GitProjectStore', () => {
  it('cria a estrutura, o .gitignore do áudio e o commit inicial', async () => {
    const dir = join(root, 'portal');
    await store.create(dir, meta);

    for (const folder of ['reunioes', 'ata', 'requisitos', 'arquitetura', 'roadmap', 'adr'])
      expect(existsSync(join(dir, folder))).toBe(true);
    expect(readFileSync(join(dir, '.gitignore'), 'utf8')).toContain('reunioes/**/*.wav');
    expect(await store.read(dir)).toEqual(meta);

    const log = await simpleGit(dir).log();
    expect(log.all.map((c) => c.message)).toEqual(['projeto: cria "Portal do Cliente"']);
    expect((await simpleGit(dir).status()).isClean()).toBe(true);
  });

  it('não versiona o áudio da reunião', async () => {
    const dir = join(root, 'portal');
    await store.create(dir, meta);
    writeFileSync(join(dir, 'reunioes', 'fala.wav'), 'RIFF');
    writeFileSync(join(dir, 'reunioes', 'mic-sem-eco.wav.part'), 'RIFF');
    writeFileSync(join(dir, 'reunioes', 'pauta.yaml.1.lintel-tmp'), 'sobra');
    writeFileSync(join(dir, 'reunioes', 'transcricao.md'), '# fala');
    await store.saveMeta(dir, { ...meta, name: 'Outro' }, 'projeto: teste');
    const files = (await simpleGit(dir).raw(['ls-files'])).split('\n');
    expect(files).toContain('reunioes/transcricao.md');
    expect(files).not.toContain('reunioes/fala.wav');
    expect(files).not.toContain('reunioes/mic-sem-eco.wav.part');
    expect(files).not.toContain('reunioes/pauta.yaml.1.lintel-tmp');
  });

  it('ao abrir projeto antigo, exclui o áudio parcial e o temporário do app sem mudar as regras da pessoa', async () => {
    const deps = projectDeps();
    const { dir, id } = await createProject(deps, { name: 'Antigo' });
    writeFileSync(join(dir, '.gitignore'), '*.wav\n*.meu');
    const git = simpleGit(dir);
    await git.add('-A').commit('regras antigas');
    writeFileSync(join(dir, 'reunioes', 'mic-sem-eco.wav.part'), 'RIFF');
    writeFileSync(join(dir, 'reunioes', 'pauta.yaml.1.lintel-tmp'), 'sobra');
    await openProject(deps, id);
    await openProject(deps, id);
    await git.add('-A');
    expect((await git.status()).isClean()).toBe(true);
    expect(readFileSync(join(dir, '.git', 'info', 'exclude'), 'utf8').match(/\*\.wav\.part/g)).toHaveLength(1);
    expect(readFileSync(join(dir, '.git', 'info', 'exclude'), 'utf8').match(/\*\.lintel-tmp/g)).toHaveLength(1);
  });

  it('guarda a edição que ainda não era versão antes de voltar', async () => {
    const dir = join(root, 'portal');
    await store.create(dir, meta);
    writeFileSync(join(dir, 'ata', 'ata.md'), 'v1');
    await simpleGit(dir).add('-A').commit('ata: v1');
    writeFileSync(join(dir, 'ata', 'ata.md'), 'editado à mão');
    writeFileSync(join(dir, 'ata', 'nova.md'), 'arquivo novo');

    const [v1] = await store.history(dir, ['ata']);
    await store.restore(dir, ['ata'], v1!.hash, 'ata: volta para v1', 'pendente');
    expect(readFileSync(join(dir, 'ata', 'ata.md'), 'utf8')).toBe('v1');
    expect(existsSync(join(dir, 'ata', 'nova.md'))).toBe(false);

    const pending = (await store.history(dir, ['ata'])).find((v) => v.message === 'pendente');
    await store.restore(dir, ['ata'], pending!.hash, 'ata: volta para a edição', 'pendente');
    expect(readFileSync(join(dir, 'ata', 'ata.md'), 'utf8')).toBe('editado à mão');
    expect(readFileSync(join(dir, 'ata', 'nova.md'), 'utf8')).toBe('arquivo novo');
  });

  it('volta a pasta da etapa para uma versão antiga num commit novo', async () => {
    const dir = join(root, 'portal');
    await store.create(dir, meta);
    const [initial] = await store.history(dir, ['ata']);

    writeFileSync(join(dir, 'ata', 'ata.md'), 'v1');
    await simpleGit(dir).add('-A').commit('ata: v1');
    writeFileSync(join(dir, 'ata', 'ata.md'), 'v2');
    await simpleGit(dir).add('-A').commit('ata: v2');
    const [v2, v1] = await store.history(dir, ['ata']);
    expect(v2?.message).toBe('ata: v2');

    await store.restore(dir, ['ata'], v1!.hash, 'ata: volta para v1', 'pendente');
    expect(readFileSync(join(dir, 'ata', 'ata.md'), 'utf8')).toBe('v1');

    await store.restore(dir, ['ata'], initial!.hash, 'ata: volta para o início', 'pendente');
    expect(existsSync(join(dir, 'ata', 'ata.md'))).toBe(false);
    expect((await store.history(dir, ['ata'])).map((v) => v.message)).toEqual([
      'ata: volta para o início',
      'ata: volta para v1',
      'ata: v2',
      'ata: v1',
      'projeto: cria "Portal do Cliente"',
    ]);
  });

  it('lista os .md da pasta da etapa, com as subpastas', async () => {
    const dir = join(root, 'portal');
    await store.create(dir, meta);
    mkdirSync(join(dir, 'reunioes', '2026-12-17-1430'));
    writeFileSync(join(dir, 'reunioes', '2026-12-17-1430', 'notas.md'), '# Notas');
    writeFileSync(join(dir, 'reunioes', '2026-12-17-1430', 'mic.wav'), 'RIFF');
    writeFileSync(join(dir, 'reunioes', 'eco.md'), 'eco');
    expect(await store.documents(dir, ['reunioes'])).toEqual([
      { path: '2026-12-17-1430/notas.md', content: '# Notas' },
      { path: 'eco.md', content: 'eco' },
    ]);
    expect(await store.documents(dir, ['nao-existe'])).toEqual([]);
  });

  it('lê null de uma pasta que não é projeto', async () => {
    expect(await store.read(root)).toBeNull();
  });
});

describe('índice SQLite com as pastas', () => {
  it('reconstrói a lista quando o banco é apagado', async () => {
    const deps = projectDeps({ ids: { newId: () => crypto.randomUUID() } });
    await createProject(deps, { name: 'Alfa' });
    await createProject(deps, { name: 'Beta' });
    const before = listProjects(deps);
    expect(before[0]?.stages.every((s) => s.status === 'nao-iniciada')).toBe(true);

    db.close();
    db = openDatabase(':memory:');
    deps.index = new SqliteProjectIndex(db);
    expect(listProjects(deps)).toEqual([]);
    expect(await rebuildIndex(deps)).toBe(2);
    expect(listProjects(deps)).toEqual(before);
  });

  it('um projeto com o .git/info estragado não impede os outros de voltarem', async () => {
    const deps = projectDeps({ ids: { newId: () => crypto.randomUUID() } });
    const broken = await createProject(deps, { name: 'Estragado' });
    await createProject(deps, { name: 'Inteiro' });
    // Só num projeto antigo, sem a linha do áudio parcial, o app escreve em `.git/info`.
    writeFileSync(join(broken.dir, '.gitignore'), '*.wav\n');
    rmSync(join(broken.dir, '.git', 'info'), { recursive: true, force: true });
    writeFileSync(join(broken.dir, '.git', 'info'), 'não é pasta');
    db.exec('DELETE FROM projects');
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(await rebuildIndex(deps)).toBe(1);
    expect(listProjects(deps).map((p) => p.name)).toEqual(['Inteiro']);
    expect(log).toHaveBeenCalledOnce();
    log.mockRestore();
  });

  it('guarda o prazo do áudio na ficha, mantém ao renomear e trata valor estranho como nunca', async () => {
    const deps = projectDeps();
    const { dir } = await createProject(deps, { name: 'Alfa' });
    expect((await store.read(dir))?.audioDays).toBeUndefined();
    await setAudioRetention(deps, 'p1', 90);
    await renameProject(deps, 'p1', 'Beta');
    expect(await store.read(dir)).toMatchObject({ name: 'Beta', audioDays: 90 });
    await expect(setAudioRetention(deps, 'p1', 0)).rejects.toThrow('a partir de 1');
    await setAudioRetention(deps, 'p1', null);
    expect(readFileSync(join(dir, 'projeto.yaml'), 'utf8')).not.toContain('apagarAudio');
    expect((await simpleGit(dir).log()).latest?.message).toBe('projeto: guarda o áudio sem prazo');
    writeFileSync(join(dir, 'projeto.yaml'), 'id: p1\nnome: Beta\napagarAudioAposDias: "7"\n');
    expect((await store.read(dir))?.audioDays).toBeUndefined();
  });

  it('guarda os nomes a ocultar na ficha e, na dúvida, mantém a ocultação ligada', async () => {
    let active = false;
    const deps = projectDeps({ agentActive: () => active });
    const { dir } = await createProject(deps, { name: 'Alfa' });
    expect(await getRedaction(deps, 'p1')).toBeNull();
    await setRedaction(deps, 'p1', [' Ana  Souza ', '', 'ana souza', 'Beto']);
    await renameProject(deps, 'p1', 'Beta');
    expect(await getRedaction(deps, 'p1')).toEqual(['Ana Souza', 'Beto']);
    await expect(setRedaction(deps, 'p1', ['Ana/Beto'])).rejects.toThrow('caractere');
    await expect(setRedaction(deps, 'p1', ['A'])).rejects.toThrow('curto demais');
    // A mensagem do commit vai no histórico que o agente lê: sem os nomes.
    expect((await simpleGit(dir).log()).all.map((c) => c.message).join()).not.toMatch(/Ana|Beto/);

    active = true;
    await expect(setRedaction(deps, 'p1', null)).rejects.toThrow('agente está trabalhando');
    active = false;
    await setRedaction(deps, 'p1', []);
    expect(await getRedaction(deps, 'p1')).toEqual([]);
    await setRedaction(deps, 'p1', null);
    expect(readFileSync(join(dir, 'projeto.yaml'), 'utf8')).not.toContain('ocultarDados');

    writeFileSync(join(dir, 'projeto.yaml'), 'id: p1\nnome: Beta\nocultarDados: true\n');
    expect(await getRedaction(deps, 'p1')).toEqual([]);
    writeFileSync(join(dir, 'projeto.yaml'), 'id: p1\nnome: Beta\nocultarDados: {nomes: [Ana/Beto, X]}\n');
    expect(await getRedaction(deps, 'p1')).toEqual(['Ana', 'Beto']);
  });

  it('guarda o vocabulário da transcrição na ficha, com a grafia da pessoa', async () => {
    const deps = projectDeps();
    const { dir } = await createProject(deps, { name: 'Alfa' });
    expect(await getVocabulary(deps, 'p1')).toEqual([]);
    await setVocabulary(deps, 'p1', [' SAP ', '', 'NF-e', 'SAP', 'Contas  a Pagar']);
    await renameProject(deps, 'p1', 'Beta');
    expect(await getVocabulary(deps, 'p1')).toEqual(['SAP', 'NF-e', 'Contas a Pagar']);
    // O histórico vai ao agente: a mensagem não leva os termos, que podem ser nomes de clientes.
    expect((await simpleGit(dir).log()).all.map((c) => c.message).join()).not.toContain('SAP');

    await expect(setVocabulary(deps, 'p1', ['CI/CD'])).rejects.toThrow('barra');
    await expect(setVocabulary(deps, 'p1', ['X'])).rejects.toThrow('curto demais');
    await expect(setVocabulary(deps, 'p1', ['x'.repeat(61)])).rejects.toThrow('longo demais');
    await expect(setVocabulary(deps, 'p1', Array.from({ length: 101 }, (_, i) => `T${i}`))).rejects.toThrow('até 100');

    await setVocabulary(deps, 'p1', []);
    expect(readFileSync(join(dir, 'projeto.yaml'), 'utf8')).not.toContain('vocabulario');
    writeFileSync(join(dir, 'projeto.yaml'), 'id: p1\nnome: Beta\nvocabulario: [SAP, CI/CD, 7, SAP]\n');
    expect(await getVocabulary(deps, 'p1')).toEqual(['SAP']);
  });

  it('guarda o estado das etapas', () => {
    const index = new SqliteProjectIndex(db);
    index.upsert({ ...meta, dir: 'C:/x' });
    db.prepare("UPDATE stages SET status = 'aprovada' WHERE stage = 'ata'").run();
    expect(index.get('p1')?.stages).toEqual({ ...initialStageStatuses(), ata: 'aprovada' });
  });
});

describe('aprovação por tag', () => {
  it('aprova, fica desatualizada quando a ata muda e pede aprovação nova quando a etapa muda', async () => {
    const deps = projectDeps();
    const project = await createProject(deps, { name: 'Portal' });
    const git = simpleGit(project.dir);
    const save = async (path: string, text: string) => {
      writeFileSync(join(project.dir, path), text);
      await git.add('-A');
      await git.commit(`${path}: muda`);
    };
    const status = async (stage: string) => (await openProject(deps, 'p1')).stages.find((s) => s.id === stage)?.status;

    await expect(approveStage(deps, 'p1', 'requisitos', 'Marina')).rejects.toThrow('ainda não tem documento');
    await save('ata/ata.md', '# Ata');
    await save('requisitos/requisitos.md', '# Requisitos');
    // Um commit em outra pasta depois: a tag vai no último commit da etapa, não no HEAD.
    await save('arquitetura/notas.md', '# Notas');

    const approved = await approveStage(deps, 'p1', 'requisitos', '  Marina (Financeiro) ');
    expect(approved.stages.find((s) => s.id === 'requisitos')?.status).toBe('aprovada');
    expect((await git.tags()).all).toEqual(['requisitos-aprovado-v1']);
    const [last] = await listStageHistory(deps, 'p1', 'requisitos');
    expect(last?.message).toBe('requisitos/requisitos.md: muda');
    expect(last?.approval).toMatchObject({ version: 1, by: 'Marina (Financeiro)' });
    await expect(approveStage(deps, 'p1', 'requisitos', 'Marina')).rejects.toThrow('já está aprovada (v1)');

    // A pauta da próxima reunião fica fora das etapas (ADR-0043): gravá-la não derruba a aprovação.
    mkdirSync(join(project.dir, 'projeto'), { recursive: true });
    await save('projeto/pauta.yaml', 'itens: []\n');
    expect(await status('requisitos')).toBe('aprovada');

    await save('ata/ata.md', '# Ata corrigida');
    expect(await status('requisitos')).toBe('desatualizada');
    expect(listProjects(deps)[0]?.stages.find((s) => s.id === 'requisitos')?.status).toBe('desatualizada');

    await save('requisitos/requisitos.md', '# Requisitos novos');
    expect(await status('requisitos')).toBe('esperando-voce');
    await approveStage(deps, 'p1', 'requisitos', 'Marina');
    expect(await status('requisitos')).toBe('aprovada');
    expect((await git.tags()).all).toEqual(['requisitos-aprovado-v1', 'requisitos-aprovado-v2']);

    // O índice some: a aprovação volta das tags.
    db.close();
    db = openDatabase(':memory:');
    deps.index = new SqliteProjectIndex(db);
    await rebuildIndex(deps);
    expect(listProjects(deps)[0]?.stages.find((s) => s.id === 'requisitos')?.status).toBe('aprovada');
  });
});

describe('etapa para trás da anterior', () => {
  it('requisitos v1, arquitetura gerada, requisitos v2: a arquitetura que espera você está para trás até ser atualizada', async () => {
    const deps = projectDeps();
    const project = await createProject(deps, { name: 'Portal' });
    const git = simpleGit(project.dir);
    const save = async (path: string, text: string) => {
      writeFileSync(join(project.dir, path), text);
      await git.add('-A');
      await git.commit(`${path}: muda`);
    };
    const pick = (summary: { stages: { id: string; status: string; behind?: boolean }[] }) => {
      const { status, behind } = summary.stages.find((s) => s.id === 'arquitetura')!;
      return [status, !!behind];
    };
    const now = async () => pick(await openProject(deps, 'p1'));

    await save('requisitos/requisitos.md', '# v1');
    await approveStage(deps, 'p1', 'requisitos', 'Marina');
    await save('arquitetura/arquitetura.md', '# sobre v1');
    expect(await now()).toEqual(['esperando-voce', false]);
    await save('requisitos/requisitos.md', '# v2');
    expect(pick(await approveStage(deps, 'p1', 'requisitos', 'Marina'))).toEqual(['esperando-voce', true]);
    // Renomear não muda o que falta fazer: a barra continua avisando que o agente vai começar.
    expect(pick(await renameProject(deps, 'p1', 'Novo nome'))).toEqual(['esperando-voce', true]);
    // Aprovar a versão velha não a deixa em dia.
    expect(pick(await approveStage(deps, 'p1', 'arquitetura', 'Marina'))).toEqual(['desatualizada', false]);
    await save('arquitetura/arquitetura.md', '# sobre v2');
    expect(await now()).toEqual(['esperando-voce', false]);
    // Já aprovada uma vez, editada e outra vez para trás.
    await save('ata/ata.md', '# Ata nova');
    expect(await now()).toEqual(['esperando-voce', true]);
    // As duas no mesmo commit: nenhuma é anterior à outra.
    writeFileSync(join(project.dir, 'requisitos/requisitos.md'), '# v3');
    await save('arquitetura/arquitetura.md', '# sobre v3');
    expect(await now()).toEqual(['esperando-voce', false]);
    // Sem conseguir comparar, o projeto ainda abre.
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
    const broken = vi.spyOn(deps.store, 'history').mockRejectedValue(new Error('git caiu'));
    expect(await now()).toEqual(['esperando-voce', false]);
    expect(quiet).toHaveBeenCalled();
    broken.mockRestore();
    quiet.mockRestore();
  });
});

describe('diff entre versões', () => {
  it('compara a versão com a anterior da etapa, só nos documentos', async () => {
    const deps = projectDeps();
    const project = await createProject(deps, { name: 'Portal' });
    const git = simpleGit(project.dir);
    const save = async (files: Record<string, string>) => {
      for (const [path, text] of Object.entries(files)) writeFileSync(join(project.dir, path), text);
      await git.add('-A');
      await git.commit('muda');
    };
    await save({ 'requisitos/requisitos.md': '# Requisitos\n\nRF-01\n', 'requisitos/requisitos.yaml': 'a: 1\n' });
    await save({ 'requisitos/requisitos.md': '# Requisitos\n\nRF-01 com boleto\n', 'requisitos/glossário.md': '# Termos\n' });

    const [latest, first] = await listStageHistory(deps, 'p1', 'requisitos');
    const changed = await diffStageVersion(deps, 'p1', 'requisitos', latest!.hash);
    expect(changed.map((f) => [f.path, f.change])).toEqual([
      ['glossário.md', 'novo'],
      ['requisitos.md', 'mudou'],
    ]);
    expect(changed[1]?.lines.filter((l) => l.kind !== 'igual')).toEqual([
      { kind: 'saiu', text: 'RF-01' },
      { kind: 'entrou', text: 'RF-01 com boleto' },
    ]);
    // O trecho que começa no meio de um bloco de código diz que cerca ficou aberta antes dele.
    const script = (last: string) => `# Uso\n\n\`\`\`sh\n${'echo ok\n'.repeat(9)}${last}\n\`\`\`\n${'\nfim'.repeat(9)}\n`;
    await save({ 'requisitos/uso.md': script('rm __a__') });
    await save({ 'requisitos/uso.md': script('rm __b__') });
    const [usage] = await listStageHistory(deps, 'p1', 'requisitos');
    expect((await diffStageVersion(deps, 'p1', 'requisitos', usage!.hash))[0]?.lines).toEqual([
      { kind: 'salto', text: '', fences: { entrou: '```', saiu: '```' } },
      ...Array.from({ length: 3 }, () => ({ kind: 'igual', text: 'echo ok' })),
      { kind: 'saiu', text: 'rm __a__' },
      { kind: 'entrou', text: 'rm __b__' },
      { kind: 'igual', text: '```' }, { kind: 'igual', text: '' }, { kind: 'igual', text: 'fim' },
    ]);
    // Uma versão que só mexe nos dados também tem o que mostrar.
    await save({ 'requisitos/requisitos.yaml': 'a: 2\n' });
    const [data] = await listStageHistory(deps, 'p1', 'requisitos');
    expect((await diffStageVersion(deps, 'p1', 'requisitos', data!.hash)).map((f) => [f.path, f.change])).toEqual([['requisitos.yaml', 'mudou']]);
    // A primeira versão da etapa entra inteira.
    const created = await diffStageVersion(deps, 'p1', 'requisitos', first!.hash);
    expect(created.map((f) => f.path)).toContain('requisitos.md');
    expect(created.find((f) => f.path === 'requisitos.md')?.change).toBe('novo');
    await expect(diffStageVersion(deps, 'p1', 'requisitos', 'abc')).rejects.toThrow('não é desta etapa');
  });
});

it('o roadmap tem versão, documentos, diff e volta com os extras da raiz', async () => {
  const dir = join(root, 'portal');
  const paths = ['roadmap', 'adr', 'AGENTS.md'];
  await store.create(dir, meta);
  const save = async (path: string, text: string) => {
    writeFileSync(join(dir, path), text);
    await simpleGit(dir).add('-A').commit(path);
  };
  await save('roadmap/README.md', '# Roadmap');
  await save('adr/0001-x.md', '# X');
  await save('AGENTS.md', '# Guia');
  await save('ata/ata.md', '# Ata');
  const history = await store.history(dir, paths);
  expect(history.map((v) => v.message)).toEqual(['AGENTS.md', 'adr/0001-x.md', 'roadmap/README.md', 'projeto: cria "Portal do Cliente"']);
  expect((await store.documents(dir, paths)).map((d) => d.path)).toEqual(['README.md', 'adr/0001-x.md', 'AGENTS.md']);
  const diff = await store.diff(dir, paths, history[2]!.hash, history[0]!.hash);
  expect(diff).toContain('adr/0001-x.md');
  expect(diff).toContain('AGENTS.md');

  await save('adr/adrs.yaml', 'adrs: []');
  const [latest] = await store.history(dir, paths);
  expect(await store.diff(dir, paths, history[0]!.hash, latest!.hash)).toContain('adr/adrs.yaml');

  // Volta para antes de o AGENTS.md existir: ele some, e a ADR fica.
  await store.restore(dir, paths, history[1]!.hash, 'roadmap: volta', 'pendente');
  expect((await store.documents(dir, paths)).map((d) => d.path)).toEqual(['README.md', 'adr/0001-x.md']);
  expect(existsSync(join(dir, 'ata', 'ata.md'))).toBe(true);
});

it('sem commit novo, reabrir não repete as consultas; commit, tag e reset por fora aparecem na leitura seguinte', async () => {
  const deps = projectDeps({ store: new GitProjectStore() });
  const { id, dir } = await createProject(deps, { name: 'Portal' });
  const git = new GitRepo(dir);
  const save = async (path: string, text: string) => {
    writeFileSync(join(dir, path), text);
    await git.commitAll(`${path}: ${text}`);
  };
  await save('ata/ata.md', 'v1');
  await approveStage(deps, id, 'ata', 'Ana');
  await save('requisitos/requisitos.md', 'v1');
  await approveStage(deps, id, 'requisitos', 'Ana');
  await save('arquitetura/arquitetura.md', 'v1');
  const statuses = async () => (await openProject(deps, id)).stages.slice(1, 3).map((s) => s.status);
  const since = vi.spyOn(GitRepo.prototype, 'commitsSince');
  expect(await statuses()).toEqual(['aprovada', 'aprovada']);
  since.mockClear();
  expect(await Promise.all([statuses(), statuses()])).toEqual([['aprovada', 'aprovada'], ['aprovada', 'aprovada']]);
  expect(since).not.toHaveBeenCalled();

  await save('ata/ata.md', 'v2');
  expect(await statuses()).toEqual(['esperando-voce', 'desatualizada']);
  await simpleGit(dir).raw(['tag', '-a', 'ata-aprovado-v2', '-m', 'Aprovado por Ana']);
  expect(await statuses()).toEqual(['aprovada', 'desatualizada']);
  await simpleGit(dir).raw(['tag', '-d', 'ata-aprovado-v2']);
  await simpleGit(dir).raw(['reset', '--hard', 'HEAD~1']);
  expect(await statuses()).toEqual(['aprovada', 'aprovada']);
  since.mockRestore();
});
