import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { simpleGit } from 'simple-git';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openDatabase, type Database } from '../../../platform/db';
import { GitRepo } from '../../../platform/git';
import type { ProjectsDeps } from '../ports';
import { approveStage } from '../usecases/approve-stage';
import { createProject } from '../usecases/create-project';
import { listStageDocuments } from '../usecases/list-stage-documents';
import { listStageHistory } from '../usecases/list-stage-history';
import { openProject } from '../usecases/open-project';
import { rebuildIndex } from '../usecases/rebuild-index';
import { GitProjectStore } from './git-project-store';
import { SqliteProjectIndex } from './sqlite-project-index';

let base: string;
const databases: Database[] = [];

function git(dir: string, ...args: string[]): string {
  return execFileSync('git', args, { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

/** Um computador: o índice e a pasta-raiz dele. */
function machine(name: string): ProjectsDeps {
  const db = openDatabase(':memory:');
  databases.push(db);
  const roots = new Set<string>();
  let ids = 0;
  return {
    store: new GitProjectStore(),
    index: new SqliteProjectIndex(db),
    roots: { defaultRoot: () => join(base, name), known: () => [...roots], remember: (root) => void roots.add(root) },
    clock: { now: () => '2026-01-05T10:00:00.000Z' },
    ids: { newId: () => `${name}-${++ids}` },
    backup: {} as ProjectsDeps['backup'],
    busy: async () => null,
    agentActive: () => false,
  };
}

beforeEach(() => {
  base = mkdtempSync(join(tmpdir(), 'lintel-clone-'));
  // Sem a configuração da máquina: B não tem user.name nem user.email.
  const config = join(base, 'gitconfig');
  writeFileSync(config, '[init]\n\tdefaultBranch = main\n');
  vi.stubEnv('GIT_CONFIG_GLOBAL', config);
  vi.stubEnv('GIT_CONFIG_NOSYSTEM', '1');
  // O simple-git não repassa GIT_CONFIG_GLOBAL: sem uma pasta de usuário vazia, leria o ~/.gitconfig de quem roda o teste.
  for (const name of ['HOME', 'USERPROFILE', 'XDG_CONFIG_HOME']) vi.stubEnv(name, base);
});

afterEach(async () => {
  vi.unstubAllEnvs();
  for (const db of databases.splice(0)) db.close();
  await rm(base, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
});

/** O projeto de A: ata e requisitos aprovados, mais um commit depois, e um remoto local. */
async function projectOnA() {
  const a = machine('a');
  const project = await createProject(a, { name: 'Portal' });
  const repo = new GitRepo(project.dir);
  writeFileSync(join(project.dir, 'ata', 'ata.md'), '# Ata\n\nDecisão um.\nDecisão dois.\n');
  await repo.commitAll('ata: primeira versão');
  await approveStage(a, project.id, 'ata', 'Ana');
  writeFileSync(join(project.dir, 'requisitos', 'requisitos.md'), '# Requisitos\n\nR1.\n');
  await repo.commitAll('requisitos: primeira versão');
  await approveStage(a, project.id, 'requisitos', 'Ana');
  writeFileSync(join(project.dir, 'arquitetura', 'arquitetura.md'), '# Arquitetura\n');
  await repo.commitAll('arquitetura: rascunho');
  const remote = join(base, 'remoto.git');
  git(base, 'init', '-q', '--bare', remote);
  git(project.dir, 'remote', 'add', 'origin', remote);
  return { a, project, remote };
}

function clone(remote: string, name: string, ...options: string[]): string {
  const dir = join(base, name);
  git(base, 'clone', '-q', ...options, pathToFileURL(remote).href, dir);
  return dir;
}

async function versions(deps: ProjectsDeps, id: string) {
  return Promise.all((['ata', 'requisitos', 'arquitetura'] as const).map((stage) => listStageHistory(deps, id, stage)));
}

const statuses = (project: { stages: { status: string }[] }) => project.stages.map((s) => s.status);

// Cada caso cria, publica e clona repositórios de verdade: com a suíte inteira em paralelo, passa de 20 s.
describe('abrir uma pasta clonada', { timeout: 90_000 }, () => {
  for (const autocrlf of ['false', 'true']) {
    it(`traz as mesmas aprovações, versões e documentos (core.autocrlf=${autocrlf})`, async () => {
      const { a, project, remote } = await projectOnA();
      git(project.dir, 'push', '-q', '--follow-tags', 'origin', 'main');
      const dir = clone(remote, 'clone', '-c', `core.autocrlf=${autocrlf}`);
      if (autocrlf === 'true') expect(readFileSync(join(dir, 'ata', 'ata.md'), 'utf8')).toContain('\r\n');

      const b = machine('b');
      const opened = await createProject(b, { dir });

      expect(statuses(opened).slice(1, 4)).toEqual(['aprovada', 'aprovada', 'esperando-voce']);
      expect(await versions(b, opened.id)).toEqual(await versions(a, project.id));
      const unix = (docs: { path: string; content: string }[]) => docs.map((d) => ({ ...d, content: d.content.replaceAll('\r\n', '\n') }));
      expect(unix(await listStageDocuments(b, opened.id, 'ata'))).toEqual(await listStageDocuments(a, project.id, 'ata'));
      expect(git(dir, 'status', '--porcelain')).toBe('');
    });
  }

  it('aprova e versiona no clone de uma máquina sem identidade no git', async () => {
    const { project, remote } = await projectOnA();
    git(project.dir, 'push', '-q', '--follow-tags', 'origin', 'main');
    const b = machine('b');
    const dir = clone(remote, 'clone');
    const opened = await createProject(b, { dir });
    expect((await simpleGit(dir).getConfig('user.email')).value).toBeNull();

    const approved = await approveStage(b, opened.id, 'arquitetura', 'Bia');

    expect(statuses(approved)[3]).toBe('aprovada');
  });

  it('completa só o que falta na identidade do git, sem trocar o nome que já existe', async () => {
    const { project, remote } = await projectOnA();
    git(project.dir, 'push', '-q', '--follow-tags', 'origin', 'main');
    const b = machine('b');
    const dir = clone(remote, 'clone');
    git(dir, 'config', 'user.name', 'Bia');
    const opened = await createProject(b, { dir });

    await approveStage(b, opened.id, 'arquitetura', 'Bia');

    expect(git(dir, 'config', '--local', 'user.name')).toBe('Bia');
    expect(git(dir, 'config', '--local', 'user.email')).toBe('lintel@localhost');
  });

  it('não inventa aprovação quando as tags não foram para o remoto', async () => {
    const { project, remote } = await projectOnA();
    git(project.dir, 'push', '-q', 'origin', 'main');
    const b = machine('b');

    const opened = await createProject(b, { dir: clone(remote, 'clone') });

    expect(statuses(opened)).not.toContain('aprovada');
    expect(statuses(opened)).not.toContain('desatualizada');
    expect((await listStageHistory(b, opened.id, 'ata')).some((v) => v.approval)).toBe(false);
  });

  it('recusa um clone raso, que não tem o histórico para provar versões nem aprovações', async () => {
    const { project, remote } = await projectOnA();
    git(project.dir, 'push', '-q', '--follow-tags', 'origin', 'main');
    const dir = clone(remote, 'b', '--depth', '1');
    const b = machine('b');

    await expect(createProject(b, { dir })).rejects.toThrow('git fetch --unshallow --tags');
    expect(b.index.list()).toEqual([]);
    // Nem a varredura da pasta-raiz o põe na lista, e ela não pode impedir o app de abrir.
    const other = machine('c');
    other.roots.remember(base);
    await rebuildIndex(other);
    expect(other.index.list().map((p) => p.dir)).not.toContain(dir);
  });

  it('recusa a pasta baixada como ZIP, sem repositório, e ela não impede o app de abrir', async () => {
    const { project } = await projectOnA();
    const dir = join(base, 'zip');
    cpSync(project.dir, dir, { recursive: true, filter: (path) => basename(path) !== '.git' });
    const b = machine('b');

    await expect(createProject(b, { dir })).rejects.toThrow('ZIP');
    b.roots.remember(base);
    await rebuildIndex(b);
    expect(b.index.list().map((p) => p.dir)).not.toContain(dir);
  });

  it('recusa o ZIP extraído dentro de outro repositório, para não versionar arquivos alheios', async () => {
    const { project } = await projectOnA();
    const outer = join(base, 'monorepo');
    mkdirSync(outer);
    git(outer, 'init', '-q');
    writeFileSync(join(outer, 'alheio.txt'), 'x');
    git(outer, 'add', '-A');
    git(outer, '-c', 'user.name=Ana', '-c', 'user.email=ana@exemplo.com', 'commit', '-qm', 'alheio');
    const dir = join(outer, 'portal');
    cpSync(project.dir, dir, { recursive: true, filter: (path) => basename(path) !== '.git' });
    const b = machine('b');

    await expect(createProject(b, { dir })).rejects.toThrow('ZIP');
    b.roots.remember(outer);
    expect(await rebuildIndex(b)).toBe(0);
  });

  it('recusa um repositório que ainda não tem commit', async () => {
    const { project } = await projectOnA();
    const dir = join(base, 'zip');
    cpSync(project.dir, dir, { recursive: true, filter: (path) => basename(path) !== '.git' });
    git(dir, 'init', '-q');

    await expect(createProject(machine('b'), { dir })).rejects.toThrow('ZIP');
  });

  it('abre o clone raso depois do comando que o aviso manda rodar', async () => {
    const { project, remote } = await projectOnA();
    git(project.dir, 'push', '-q', '--follow-tags', 'origin', 'main');
    const dir = clone(remote, 'clone', '--depth', '1');
    git(dir, 'fetch', '-q', '--unshallow', '--tags');

    expect(statuses(await createProject(machine('b'), { dir })).slice(1, 3)).toEqual(['aprovada', 'aprovada']);
  });

  it('abre o projeto sem aprovação cujo histórico o git não consegue ler', async () => {
    const a = machine('a');
    const { id, dir } = await createProject(a, { name: 'Portal' });
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    writeFileSync(join(dir, 'ata', 'ata.md'), '# Ata\n');
    rmSync(join(dir, '.git', 'refs', 'heads', 'main'));

    expect(statuses(await openProject(a, id))[1]).toBe('nao-iniciada');
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });

  it('um repositório corrompido não tira os outros projetos da reconstrução', async () => {
    const { project, remote } = await projectOnA();
    git(project.dir, 'push', '-q', '--follow-tags', 'origin', 'main');
    const root = join(base, 'raiz');
    mkdirSync(root);
    rmSync(join(clone(remote, join('raiz', 'a-corrompido')), '.git', 'HEAD'));
    const good = clone(remote, join('raiz', 'b-bom'));
    const b = machine('b');
    b.roots.remember(root);

    await rebuildIndex(b);

    expect(b.index.list().map((p) => p.dir)).toEqual([good]);
  });

  it('não troca em silêncio a pasta de um projeto que ainda existe aqui', async () => {
    const { a, project, remote } = await projectOnA();
    git(project.dir, 'push', '-q', '--follow-tags', 'origin', 'main');
    const dir = clone(remote, 'clone');

    await expect(createProject(a, { dir })).rejects.toThrow(project.dir);
    expect(a.index.get(project.id)?.dir).toBe(project.dir);
  });

  it('reabre a própria pasta escrita de outro jeito e aponta para a nova quando a antiga sumiu', async () => {
    const { a, project, remote } = await projectOnA();
    git(project.dir, 'push', '-q', '--follow-tags', 'origin', 'main');
    const same = process.platform === 'win32' ? project.dir.toUpperCase().replaceAll(sep, '/') + '/' : project.dir + sep;
    expect((await createProject(a, { dir: same })).id).toBe(project.id);
    expect((await createProject(a, { dir: project.dir })).dir).toBe(project.dir);

    const dir = clone(remote, 'clone');
    await rm(project.dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    const moved = await createProject(a, { dir });

    expect(moved.dir).toBe(dir);
    expect(statuses(moved)[1]).toBe('aprovada');
  });
});
