import { dirname, join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { StageVersion } from '../../../../shared/contracts';
import { initialStageStatuses, InvalidProjectName, ProjectNotFound, type ProjectMeta, type StageStatuses } from '../domain/project';
import type { IndexedProject, ProjectIndex, ProjectsDeps, ProjectStore } from '../ports';
import { archiveProject } from './archive-project';
import { createProject } from './create-project';
import { listProjects } from './list-projects';
import { listStageHistory } from './list-stage-history';
import { openProject } from './open-project';
import { rebuildIndex } from './rebuild-index';
import { renameProject } from './rename-project';
import { restoreStageVersion } from './restore-stage-version';

/** Pastas em memória: dir → meta e commits. */
class FakeStore implements ProjectStore {
  readonly dirs = new Map<string, { meta: ProjectMeta; commits: StageVersion[] }>();
  private seq = 0;

  async exists(dir: string) {
    return this.dirs.has(dir);
  }
  async create(dir: string, meta: ProjectMeta) {
    this.dirs.set(dir, { meta, commits: [] });
    this.commit(dir, `projeto: cria "${meta.name}"`);
  }
  async read(dir: string) {
    return this.dirs.get(dir)?.meta ?? null;
  }
  async hasFullHistory(_dir: string): Promise<boolean> {
    return true;
  }
  async saveMeta(dir: string, meta: ProjectMeta, message: string) {
    this.dirs.get(dir)!.meta = meta;
    this.commit(dir, message);
  }
  async findProjects(root: string) {
    return [...this.dirs.keys()].filter((dir) => dirname(dir) === root);
  }
  async history(dir: string) {
    return [...this.dirs.get(dir)!.commits].reverse();
  }
  async hasDocument() {
    return false;
  }
  async documents() {
    return [];
  }
  async restore(dir: string, _paths: readonly string[], _hash: string, message: string) {
    this.commit(dir, message);
  }
  async diff() {
    return '';
  }
  async approvals(_dir: string) {
    return [];
  }
  async approve() {}
  async stateApprovals() {
    return [];
  }
  async hasPending() {
    return false;
  }
  async commitPending() {}
  async head() {
    return null;
  }
  async changedSince() {
    return false;
  }
  private commit(dir: string, message: string) {
    this.dirs.get(dir)!.commits.push({ hash: `h${++this.seq}`.padEnd(8, '0'), date: '2026-12-17', message });
  }
}

class FakeIndex implements ProjectIndex {
  rows = new Map<string, IndexedProject>();
  list() {
    return [...this.rows.values()];
  }
  get(id: string) {
    return this.rows.get(id) ?? null;
  }
  upsert(project: Omit<IndexedProject, 'stages'>, stages?: StageStatuses) {
    const row = { ...project, stages: stages ?? this.rows.get(project.id)?.stages ?? initialStageStatuses() };
    this.rows.set(project.id, row);
    return row;
  }
  count() {
    return this.rows.size;
  }
}

const root = join('C:', 'Projetos');
let deps: ProjectsDeps & { store: FakeStore; index: FakeIndex };
let known: string[];

beforeEach(() => {
  let n = 0;
  known = [];
  deps = {
    store: new FakeStore(),
    index: new FakeIndex(),
    roots: { defaultRoot: () => root, known: () => known, remember: (r) => void known.push(r) },
    clock: { now: () => '2026-12-17T10:00:00.000Z' },
    ids: { newId: () => `id-${++n}` },
    // A cópia é testada com o disco de verdade, em adapters/fs-project-backup.test.ts.
    backup: {} as ProjectsDeps['backup'],
    busy: async () => null,
    agentActive: () => false,
  };
});

describe('createProject', () => {
  it('com dir, a pasta escolhida é o projeto e leva o nome dela', async () => {
    const dir = join('D:', 'Clientes', 'Portal Novo');
    const project = await createProject(deps, { dir });
    expect(project).toMatchObject({ name: 'Portal Novo', dir });
    expect(known).toEqual([join('D:', 'Clientes')]);
    // Escolher de novo a mesma pasta não cria outro projeto: põe o que já existe no índice.
    deps.index.rows.clear();
    expect(await createProject(deps, { dir })).toMatchObject({ id: project.id, dir });
    expect(deps.store.dirs.size).toBe(1);
  });

  it('cria a pasta na raiz padrão, põe no índice e devolve as etapas não iniciadas', async () => {
    const project = await createProject(deps, { name: ' Portal do Cliente ' });
    expect(project.name).toBe('Portal do Cliente');
    expect(project.dir).toBe(join(root, 'portal-do-cliente'));
    expect(project.stages.map((s) => s.status)).toEqual(Array(5).fill('nao-iniciada'));
    expect(deps.store.dirs.get(project.dir)?.commits).toHaveLength(1);
    expect(listProjects(deps)).toEqual([project]);
    expect(known).toEqual([root]);
  });

  it('não reaproveita uma pasta que já existe', async () => {
    await createProject(deps, { name: 'Portal' });
    const second = await createProject(deps, { name: 'portal' });
    expect(second.dir).toBe(join(root, 'portal-2'));
  });

  it('usa a pasta-raiz pedida e recusa nome vazio', async () => {
    const other = join('D:', 'Clientes');
    expect((await createProject(deps, { name: 'X', root: other })).dir).toBe(join(other, 'x'));
    await expect(createProject(deps, { name: '  ' })).rejects.toThrow(InvalidProjectName);
  });
});

describe('renameProject e archiveProject', () => {
  it('grava o nome novo na pasta com um commit e mantém o caminho', async () => {
    const { id, dir } = await createProject(deps, { name: 'Portal' });
    const renamed = await renameProject(deps, id, 'Portal 2.0');
    expect(renamed).toMatchObject({ name: 'Portal 2.0', dir });
    expect(deps.store.dirs.get(dir)?.meta.name).toBe('Portal 2.0');
    expect(deps.store.dirs.get(dir)?.commits.at(-1)?.message).toBe('projeto: renomeia "Portal" para "Portal 2.0"');
  });

  it('não faz commit quando o nome não muda', async () => {
    const { id, dir } = await createProject(deps, { name: 'Portal' });
    await renameProject(deps, id, 'Portal');
    expect(deps.store.dirs.get(dir)?.commits).toHaveLength(1);
  });

  it('arquiva sem apagar a pasta', async () => {
    const { id, dir } = await createProject(deps, { name: 'Portal' });
    expect((await archiveProject(deps, id)).archived).toBe(true);
    expect(deps.store.dirs.get(dir)?.meta.archived).toBe(true);
  });
});

describe('openProject', () => {
  it('relê o projeto.yaml, que pode ter mudado fora do app', async () => {
    const { id, dir } = await createProject(deps, { name: 'Portal' });
    deps.store.dirs.get(dir)!.meta.name = 'Editado à mão';
    expect((await openProject(deps, id)).name).toBe('Editado à mão');
  });

  it('avisa quando a pasta sumiu', async () => {
    const { id, dir } = await createProject(deps, { name: 'Portal' });
    deps.store.dirs.delete(dir);
    await expect(openProject(deps, id)).rejects.toThrow(ProjectNotFound);
  });

  it('consulta o git de todas as etapas aprovadas ao mesmo tempo, sem trocar o estado de cada uma', async () => {
    const { id } = await createProject(deps, { name: 'Portal' });
    const tag = (stage: 'ata' | 'requisitos' | 'arquitetura', commit: string) => ({ stage, version: 1, commit, by: 'Ana', date: '2026-12-17' });
    vi.spyOn(deps.store, 'approvals').mockResolvedValue([tag('ata', 'a'), tag('requisitos', 'r'), tag('arquitetura', 'q')] as never);
    let waiting = 0;
    let most = 0;
    vi.spyOn(deps.store, 'changedSince').mockImplementation(async (...[, hash, paths]: unknown[]) => {
      most = Math.max(most, ++waiting);
      await new Promise((resolve) => setTimeout(resolve, 0));
      waiting--;
      // Desde a aprovação dos requisitos mudou a própria pasta; desde a da arquitetura, uma anterior.
      return hash === 'r' ? (paths as string[]).includes('requisitos') : hash === 'q' && !(paths as string[]).includes('arquitetura');
    });
    const { stages } = await openProject(deps, id);
    expect(stages.map((s) => s.status)).toEqual(['nao-iniciada', 'aprovada', 'esperando-voce', 'desatualizada', 'nao-iniciada']);
    expect(most).toBe(6);
  });

  it('se uma consulta do git falha com as outras rodando, não grava nada e abre na próxima vez', async () => {
    const { id } = await createProject(deps, { name: 'Portal' });
    const tag = (stage: 'ata' | 'requisitos' | 'arquitetura') => ({ stage, version: 1, commit: stage, by: 'Ana', date: '2026-12-17' });
    vi.spyOn(deps.store, 'approvals').mockResolvedValue([tag('ata'), tag('requisitos'), tag('arquitetura')] as never);
    const before = structuredClone(deps.index.get(id));
    const upsert = vi.spyOn(deps.index, 'upsert');
    let calls = 0;
    const loose = vi.fn();
    process.on('unhandledRejection', loose);
    const changed = vi.spyOn(deps.store, 'changedSince').mockImplementation(async () => {
      const call = ++calls;
      await new Promise((resolve) => setTimeout(resolve, call * 5));
      // Falham a do meio, com as outras pendentes, e a última, depois de a abertura já ter falhado.
      if (call === 2 || call === 6) throw new Error(`git ${call}`);
      return true;
    });
    await expect(openProject(deps, id)).rejects.toThrow('git 2');
    await new Promise((resolve) => setTimeout(resolve, 80));
    process.off('unhandledRejection', loose);
    expect(upsert).not.toHaveBeenCalled();
    expect(loose).not.toHaveBeenCalled();
    expect(deps.index.get(id)).toEqual(before);
    changed.mockResolvedValue(false);
    expect((await openProject(deps, id)).stages[1]?.status).toBe('aprovada');
  });

  it('documento gerado e nunca aprovado espera você, menos na Reunião, que não tem aprovação', async () => {
    const { id, dir } = await createProject(deps, { name: 'Portal' });
    const statuses = async () => (await openProject(deps, id)).stages.map((s) => s.status);
    const hasDocument = vi.spyOn(deps.store, 'hasDocument').mockImplementation((async (_dir: string, paths: string[]) => ['reunioes', 'ata'].includes(paths[0]!)) as never);
    // Só o commit da criação: o agente ainda está escrevendo, e não há versão para aprovar.
    expect(await statuses()).toEqual(Array(5).fill('nao-iniciada'));
    await deps.store.saveMeta(dir, deps.store.dirs.get(dir)!.meta, 'ata: gera');
    expect(await statuses()).toEqual(['nao-iniciada', 'esperando-voce', 'nao-iniciada', 'nao-iniciada', 'nao-iniciada']);
    // As ADRs vêm antes das fases: sozinhas, não são o roadmap a revisar.
    expect(hasDocument.mock.calls.map((call) => (call as unknown[])[1])).toContainEqual(['roadmap']);
    hasDocument.mockResolvedValue(false);
    expect(await statuses()).toEqual(Array(5).fill('nao-iniciada'));
    // Uma pasta que não dá para ler não impede de abrir o projeto.
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    hasDocument.mockRejectedValue(new Error('EPERM'));
    expect(await statuses()).toEqual(Array(5).fill('nao-iniciada'));
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });

  it('dois projetos abertos juntos não trocam o estado um do outro, e sem aprovação não consulta mudança', async () => {
    const a = await createProject(deps, { name: 'A' });
    const b = await createProject(deps, { name: 'B' });
    const c = await createProject(deps, { name: 'C' });
    const tag = { stage: 'ata', version: 1, commit: 'x', by: 'Ana', date: '2026-12-17' };
    vi.spyOn(deps.store, 'approvals').mockImplementation(async (dir) => (dir === c.dir ? [] : [tag]) as never);
    const changed = vi.spyOn(deps.store, 'changedSince').mockImplementation((async (dir: string, _hash: string, paths: string[]) => {
      await new Promise((resolve) => setTimeout(resolve, dir === a.dir ? 15 : 1));
      return dir === a.dir && paths.includes('ata');
    }) as never);
    const [openA, openB, openC] = await Promise.all([a, b, c].map(({ id }) => openProject(deps, id)));
    expect([openA, openB, openC].map((p) => p!.stages[1]!.status)).toEqual(['esperando-voce', 'aprovada', 'nao-iniciada']);
    expect(changed.mock.calls.some((call) => (call as unknown[])[0] === c.dir)).toBe(false);
  });
});

describe('rebuildIndex', () => {
  it('reconstrói a lista a partir das pastas quando o índice some', async () => {
    const other = join('D:', 'Clientes');
    await createProject(deps, { name: 'A' });
    await createProject(deps, { name: 'B', root: other });
    const before = listProjects(deps);

    deps.index = new FakeIndex();
    expect(await rebuildIndex(deps)).toBe(2);
    expect(listProjects(deps)).toEqual(before);
  });

  it('a pasta que o git recusa e o projeto que falha não impedem os outros', async () => {
    const refused = await createProject(deps, { name: 'A' });
    const broken = await createProject(deps, { name: 'B' });
    const unreadable = await createProject(deps, { name: 'BB' });
    await createProject(deps, { name: 'C' });
    const { store } = deps;
    const read = store.read.bind(store);
    store.read = async (dir) => {
      if (dir === unreadable.dir) throw new Error('Pasta .git/info inválida.');
      return read(dir);
    };
    store.hasFullHistory = async (dir) => {
      if (dir === refused.dir) throw new Error('dubious ownership');
      return true;
    };
    store.approvals = async (dir) => {
      if (dir === broken.dir) throw new Error('objeto corrompido');
      return [];
    };
    deps.index = new FakeIndex();
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(await rebuildIndex(deps)).toBe(1);
    expect(listProjects(deps).map((p) => p.name)).toEqual(['C']);
    for (const { dir } of [refused, broken, unreadable]) expect(log).toHaveBeenCalledWith(expect.stringContaining(dir), expect.any(Error));
    expect(log).toHaveBeenCalledTimes(3);
    log.mockRestore();
  });
});

describe('histórico da etapa', () => {
  it('volta para uma versão com um commit novo', async () => {
    const { id } = await createProject(deps, { name: 'Portal' });
    const [first] = await listStageHistory(deps, id, 'ata');
    const after = await restoreStageVersion(deps, id, 'ata', first!.hash);
    expect(after).toHaveLength(2);
    expect(after[0]?.message).toBe(`ata: volta para a versão ${first!.hash.slice(0, 7)}`);
  });

  it('com o agente trabalhando no projeto, recusa sem gravar nada', async () => {
    const { id } = await createProject(deps, { name: 'Portal' });
    const [first] = await listStageHistory(deps, id, 'ata');
    const restore = vi.spyOn(deps.store, 'restore');
    // O agente pode começar enquanto o histórico é lido: a conferência vale na hora de gravar.
    let active = false;
    deps.agentActive = () => active;
    const history = deps.store.history.bind(deps.store);
    vi.spyOn(deps.store, 'history').mockImplementationOnce(async (...args) => {
      active = true;
      return history(...args);
    });
    await expect(restoreStageVersion(deps, id, 'ata', first!.hash)).rejects.toThrow('O agente está trabalhando neste projeto.');
    expect(restore).not.toHaveBeenCalled();
    active = false;
    await restoreStageVersion(deps, id, 'ata', first!.hash);
    expect(restore).toHaveBeenCalledTimes(1);
  });

  it('recusa um hash que não é da etapa', async () => {
    const { id } = await createProject(deps, { name: 'Portal' });
    await expect(restoreStageVersion(deps, id, 'ata', 'naoexiste')).rejects.toThrow();
  });
});
