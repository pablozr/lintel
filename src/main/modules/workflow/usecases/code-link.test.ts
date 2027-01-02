import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { GitRepo } from '../../../platform/git';
import { GitProjectStore } from '../../projects/adapters/git-project-store';
import { approveCurrentState, currentStateApproval } from '../../projects/usecases/current-state-approval';
import { GitCodeSource } from '../adapters/git-code-source';
import { GitWorkspace } from '../adapters/git-workspace';
import type { CodeLink, WorkflowDeps } from '../ports';
import {
  acceptCodeConsent,
  approveState,
  getCodeLink,
  getCurrentState,
  linkCode,
  unlinkCode,
} from './code-link';

let base: string;
let project: string;
let repo: string;
let userData: string;
let link: CodeLink | null;
let chosen: string | null;
let running: boolean;
let deps: WorkflowDeps;

const put = (root: string, path: string, content: string) => {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), content);
};
const initRepo = (dir: string) => {
  execFileSync('git', ['-C', dir, 'init', '-q']);
  execFileSync('git', ['-C', dir, 'add', '-A'], { stdio: 'pipe' });
};

beforeEach(async () => {
  base = mkdtempSync(join(tmpdir(), 'lintel-ligar-'));
  project = join(base, 'projeto');
  repo = join(base, 'loja');
  userData = join(base, 'dados');
  for (const dir of [project, repo, userData]) mkdirSync(dir);
  await new GitRepo(project).init({ anonymous: true });
  writeFileSync(join(project, 'projeto.yaml'), 'id: p1\n');
  await new GitRepo(project).commitAll('início');
  put(repo, 'src/api.ts', 'export {}\n');
  put(repo, '.env', 'SENHA=x\n');
  initRepo(repo);
  link = null;
  chosen = repo;
  running = false;
  const store = new GitProjectStore();
  deps = {
    workspace: new GitWorkspace({ check: async () => undefined }),
    projectDir: () => project,
    chat: { activeRun: () => (running ? {} : null) },
    clock: { now: () => '2026-12-30T10:00:00.000Z' },
    code: {
      links: { get: () => link, set: (_id: string, next: CodeLink | null) => void (link = next) },
      source: new GitCodeSource(),
      approvals: {
        get: (dir: string) => currentStateApproval({ store }, dir),
        approve: (dir: string, by: string) => approveCurrentState({ store }, dir, by),
      },
      chooseFolder: async () => chosen,
      privateDirs: () => [userData],
    },
  } as unknown as WorkflowDeps;
});

afterEach(() => rmSync(base, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }));

describe('ligar o repositório', () => {
  it('sem ligação não lê nada', async () => {
    expect(await getCodeLink(deps, 'p1')).toMatchObject({ path: null, problem: null, files: [] });
    expect(await getCurrentState(deps, 'p1')).toMatchObject({ linked: false, diagram: null, approval: null, changes: null });
  });

  it('liga, conta o que iria e o que fica fora por segurança, e desliga', async () => {
    const view = await linkCode(deps, 'p1');
    expect(view.files).toEqual(['src/api.ts']);
    expect(view.excluded.find((g) => g.reason === 'segredo')).toMatchObject({ security: true, paths: ['.env'] });
    expect(view.providers.map((p) => [p.id, p.accepted, p.blocked === null])).toEqual([
      ['claude', false, true],
      ['codex', false, false],
      ['opencode', false, true],
    ]);
    expect((await unlinkCode(deps, 'p1')).path).toBeNull();
    expect(link).toBeNull();
  });

  it('cancelar o seletor não muda nada', async () => {
    chosen = null;
    expect((await linkCode(deps, 'p1')).path).toBeNull();
  });

  it.each([
    ['a própria pasta do projeto', () => project],
    ['uma pasta que contém o projeto', () => base],
    ['a pasta de dados do app', () => userData],
    ['um repositório dentro da pasta do projeto', () => join(project, 'dentro')],
  ])('recusa %s', async (_name, dir) => {
    mkdirSync(dir(), { recursive: true });
    if (dir() !== project) execFileSync('git', ['-C', dir(), 'init', '-q']);
    chosen = dir();
    await expect(linkCode(deps, 'p1')).rejects.toThrow('separado');
    expect(link).toBeNull();
  });

  it('o aceite vale para o par repositório e provedor', async () => {
    await linkCode(deps, 'p1');
    await acceptCodeConsent(deps, 'p1', 'claude');
    expect((await linkCode(deps, 'p1')).providers[0]!.accepted).toBe(true);
    const other = join(base, 'outro');
    put(other, 'a.ts', 'export {}\n');
    initRepo(other);
    chosen = other;
    expect((await linkCode(deps, 'p1')).providers[0]!.accepted).toBe(false);
    await expect(acceptCodeConsent(deps, 'p1', 'codex')).rejects.toThrow('Codex');
  });

  it('o repositório que sumiu aparece como problema', async () => {
    await linkCode(deps, 'p1');
    rmSync(repo, { recursive: true, force: true });
    expect((await getCodeLink(deps, 'p1')).problem).toContain('não existe mais');
  });
});

describe('portão do estado atual', () => {
  const generate = () => {
    put(project, 'atual/diagrama.mmd', 'flowchart LR\n  api["API"]:::service\n');
    put(project, 'atual/resumo.md', '## api\n\n- `src/api.ts`\n');
  };

  it('confere o que foi gerado e aprova com nome', async () => {
    await linkCode(deps, 'p1');
    await expect(approveState(deps, 'p1', 'Ana')).rejects.toThrow('ainda não foi gerado');
    generate();
    const view = await approveState(deps, 'p1', 'Ana');
    expect(view).toMatchObject({ generated: true, problems: [], approval: { version: 1, by: 'Ana', upToDate: true }, changes: null });
  });

  it('não aprova com arquivo citado que não existe, nem com o agente escrevendo', async () => {
    await linkCode(deps, 'p1');
    generate();
    running = true;
    await expect(approveState(deps, 'p1', 'Ana')).rejects.toThrow('agente');
    running = false;
    put(project, 'atual/resumo.md', '## api\n\n- `.env`\n');
    await expect(approveState(deps, 'p1', 'Ana')).rejects.toThrow('confira');
    expect((await getCurrentState(deps, 'p1')).approval).toBeNull();
  });

  it('mostra o que a proposta muda', async () => {
    await linkCode(deps, 'p1');
    generate();
    put(project, 'arquitetura/diagrama.mmd', 'flowchart LR\n  api["API"]:::service\n  db["Banco"]:::db\n  api -->|"grava"| db\n');
    const { changes } = await getCurrentState(deps, 'p1');
    expect(changes!.nodes.map((n) => [n.id, n.change])).toEqual([
      ['db', 'entra'],
      ['api', 'fica'],
    ]);
  });
});
