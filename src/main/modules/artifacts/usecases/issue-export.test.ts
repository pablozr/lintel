import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, expect, it, vi } from 'vitest';
import { parse, stringify } from 'yaml';
import type { StageVersion } from '../../../../shared/contracts';
import { GitRepo } from '../../../platform/git';
import { FsArtifactFiles } from '../adapters/fs-artifact-files';
import { GitArtifactCommits } from '../adapters/git-artifact-commits';
import { parseRepository, type TrackedIssue } from '../domain/issue-export';
import type { ArtifactsDeps, IssueTracker } from '../ports';
import { exportIssues } from './export-issues';
import { planIssueExport, startIssueExport } from './plan-issue-export';

const task = (id: string, tarefa: string, depende_de: string[] = []) => ({ id, tarefa, depende_de });
const phase = (numero: number, nome: string, depende_de: number[], entra: object[]) => ({
  numero,
  nome,
  depende_de,
  adrs: ['0001'],
  requisitos: ['RF-01'],
  objetivo: `Entregar ${nome}.`,
  entra,
  fica_fora: ['O resto.'],
  entregaveis: ['A tela.'],
  pronto_quando: [{ criterio: 'Abre.', verificar: 'npm test' }, { criterio: 'Salva.', verificar: 'npm test' }],
  notas: [],
});
const FIRST = () => ({
  projeto: 'Loja',
  modo: 'completo',
  resumo: 'Uma loja.',
  regras: [],
  fases: [
    phase(1, 'Pedido', [], [task('T-01', 'Criar as tabelas.'), task('T-02', 'Usar o @angular/core na tela.'), task('T-03', 'Ligar os dois.', ['T-01', 'T-02'])]),
    phase(2, 'Aprovação', [1], [task('T-04', 'Fazer o painel.')]),
  ],
});
const REQUIREMENTS = `projeto: Loja
funcionais:
  - id: RF-01
    texto: O cliente faz um pedido.
    criterios: [O pedido aparece na lista.]
    origem: { reuniao: 2026-12-10-1400, t: "12:34", falante: Marina }
`;
const approval = (version: number, hash: string): StageVersion => ({ hash, date: '2026-12-20', message: 'x', approval: { version, by: 'Ana', date: '2026-12-20T10:00:00' } });

/** O GitHub em memória: como o de verdade, só sabe o que foi gravado nele. */
class MemoryIssues implements IssueTracker {
  issues: (TrackedIssue & { edits: number })[] = [];
  failAt = Infinity;
  async repository(name: string) {
    return { name, url: `https://github.com/${name}`, public: false };
  }
  async list(_repository: string, mark: string) {
    return this.issues.filter((i) => i.body.includes(mark)).map((i) => ({ ...i }));
  }
  async create(repository: string, issue: Parameters<IssueTracker['create']>[1]) {
    const number = this.issues.length + 1;
    if (number >= this.failAt) throw new Error('caiu');
    const url = `https://github.com/${repository}/issues/${number}`;
    this.issues.push({ ...issue, number, url, closed: false, edits: 0 });
    return url;
  }
  async update(url: string, { title, body, parent, block, unblock }: Parameters<IssueTracker['update']>[1]) {
    const issue = this.issues.find((i) => i.url === url)!;
    Object.assign(issue, { title: title ?? issue.title, body: body ?? issue.body, parent: parent ?? issue.parent, edits: issue.edits + 1 });
    issue.blockedBy = [...issue.blockedBy.filter((u) => !unblock.includes(u)), ...block];
  }
  get(start: string) {
    return this.issues.find((i) => i.title.startsWith(start))!;
  }
}

let github: MemoryIssues;
let disk: Map<string, string>;
let commits: string[];
let committed: Map<string, string>;
let versions: StageVersion[];
let roadmaps: Record<string, object>;
let deps: ArtifactsDeps;

beforeEach(() => {
  github = new MemoryIssues();
  disk = new Map();
  commits = [];
  committed = new Map();
  versions = [approval(1, 'h1')];
  roadmaps = { h1: FIRST() };
  deps = {
    stages: { stage: async () => ({ dir: 'C:/p', projectName: 'Loja', versions }) },
    files: { read: async (_d: string, path: string) => disk.get(path) ?? null, write: async (_d: string, path: string, text: string) => void disk.set(path, text) },
    commits: {
      // Como o git: sem mudança desde o último, não há commit.
      commit: async (_d: string, paths: string[], message: string) => {
        if (paths.every((path) => committed.get(path) === disk.get(path))) return;
        for (const path of paths) committed.set(path, disk.get(path)!);
        commits.push(`${message}|${paths.join()}`);
      },
      read: async (_d: string, hash: string, path: string) => (path === 'roadmap/roadmap.yaml' ? stringify(roadmaps[hash]) : path === 'requisitos/requisitos.yaml' ? REQUIREMENTS : null),
    },
    issues: github,
  } as unknown as ArtifactsDeps;
});

const plan = () => planIssueExport(deps, 'p1', 'ana/loja');
const send = (version = 1) => exportIssues(deps, 'p1', 'ana/loja', version);
const actions = async () => Object.fromEntries((await plan()).items.map((i) => [i.key, i.action]));
/** Aprova outra versão, com o roadmap mudado. */
const approve = (change: (roadmap: ReturnType<typeof FIRST>) => void) => {
  const roadmap = FIRST();
  change(roadmap);
  roadmaps['h2'] = roadmap;
  versions = [approval(2, 'h2'), ...versions];
};

it('cada fase vira issue, com as tarefas dentro e as dependências; ver a lista não cria nada', async () => {
  expect(Object.values(await actions())).toEqual(Array(6).fill('criar'));
  expect(github.issues).toHaveLength(0);

  expect(await send()).toEqual({ created: 6, updated: 0, url: 'https://github.com/ana/loja/issues' });
  const url = (start: string) => github.get(start).url;
  expect(github.get('T-03')).toMatchObject({ parent: url('Fase 1'), blockedBy: [url('T-01'), url('T-02')] });
  expect(github.get('T-04')).toMatchObject({ parent: url('Fase 2'), blockedBy: [] });
  expect(github.get('Fase 2')).toMatchObject({ parent: null, blockedBy: [url('Fase 1')] });
  expect(github.get('Fase 1').body).toContain('O pedido aparece na lista.');
  expect(parse(disk.get('projeto/github.yaml')!)).toEqual({ repositorio: 'ana/loja' });
  expect(await startIssueExport(deps, 'p1')).toMatchObject({ repository: 'ana/loja', approved: { version: 1 } });
});

it('não leva fala nem nome de quem falou, e não menciona conta do GitHub', async () => {
  await send();
  const all = github.issues.map((i) => i.body).join('\n');
  expect(all).not.toMatch(/Marina|12:34|2026-12-10/);
  expect(all).not.toContain('@angular');
});

it('dois envios ao mesmo tempo criam cada issue uma vez, e o segundo avisa', async () => {
  const [first, second] = await Promise.allSettled([send(), send()]);
  expect(first).toMatchObject({ status: 'fulfilled', value: { created: 6 } });
  expect(second).toMatchObject({ status: 'rejected', reason: { message: expect.stringContaining('já estão sendo enviadas') } });
  expect(github.issues).toHaveLength(6);
  expect(await send()).toMatchObject({ created: 0, updated: 0 });
});

it('um envio que falha não prende o próximo', async () => {
  github.failAt = 3;
  await expect(send()).rejects.toThrow('Parou em');
  github.failAt = Infinity;
  await send();
  expect(github.issues).toHaveLength(6);
});

it('exportar de novo não duplica nem reescreve', async () => {
  await send();
  expect(new Set(Object.values(await actions()))).toEqual(new Set(['igual']));
  expect(await send()).toMatchObject({ created: 0, updated: 0 });
  expect(github.issues).toHaveLength(6);
  expect(commits).toEqual(['projeto: escolhe o repositório das issues|projeto/github.yaml']);
});

it('se cair no meio, exportar de novo continua dali', async () => {
  github.failAt = 4;
  await expect(send()).rejects.toThrow(/Parou em T-03, com 3 criadas/);
  github.failAt = Infinity;
  expect(await send()).toMatchObject({ created: 3 });
  expect(github.issues).toHaveLength(6);
  expect(github.get('T-03').blockedBy).toHaveLength(2);
});

it('atualiza só o que mudou, e guarda o que o time escreveu, marcou e ligou', async () => {
  await send();
  const phase1 = github.get('Fase 1');
  phase1.body = `Dono: Bia\r\n\r\n${phase1.body.replace('- [ ] Abre.', '- [x] Abre.').replace(/\n/g, '\r\n')}\r\n\r\nVer o Figma.`;
  github.get('T-03').blockedBy.push('https://github.com/outra/coisa/issues/9');
  github.get('T-01').title = 'Tabelas (Bia)';
  expect((await actions())['fase-1']).toBe('igual');

  approve(({ fases }) => {
    fases[0]!.objetivo = 'Outro objetivo.';
    fases[0]!.pronto_quando[1]!.criterio = 'Salva no banco.';
    fases[0]!.entra = [task('T-01', 'Criar as tabelas.'), task('T-02', 'Usar o @angular/core na tela.'), task('T-03', 'Ligar os dois.', ['T-02']), task('T-05', 'Testar.', ['T-03'])];
  });
  expect(await actions()).toEqual({ 'fase-1': 'atualizar', 'T-01': 'igual', 'T-02': 'igual', 'T-03': 'atualizar', 'T-05': 'criar', 'fase-2': 'igual', 'T-04': 'igual' });
  expect(await send(2)).toMatchObject({ created: 1, updated: 2 });

  const body = github.get('Fase 1').body;
  expect(body).toMatch(/^Dono: Bia\n\n<!-- lintel:/);
  expect(body).toMatch(/<!-- \/lintel -->\n\nVer o Figma\.$/);
  expect(body).toContain('- [x] Abre.');
  expect(body).toContain('- [ ] Salva no banco.');
  expect(body).toContain('Outro objetivo.');
  expect(body).not.toContain('Entregar Pedido.');
  expect(github.get('T-03').blockedBy).toEqual([github.get('T-02').url, 'https://github.com/outra/coisa/issues/9']);
  expect(github.get('Tabelas (Bia)').edits).toBe(0);
  expect(new Set(Object.values(await actions()))).toEqual(new Set(['igual']));
});

it('remove o bloqueio da tarefa retirada e transfere a tarefa da fase retirada', async () => {
  await send();
  github.get('T-01').closed = true;
  approve(({ fases }) => {
    fases[0]!.entra = [task('T-02', 'Usar o @angular/core na tela.'), task('T-03', 'Ligar os dois.', ['T-02']), task('T-04', 'Fazer o painel.')];
    fases.pop();
  });
  expect(await actions()).toMatchObject({ 'T-03': 'atualizar', 'T-04': 'atualizar' });
  expect(await send(2)).toMatchObject({ updated: 2 });
  expect(github.get('T-03').blockedBy).toEqual([github.get('T-02').url]);
  expect(github.get('T-04').parent).toBe(github.get('Fase 1').url);
  expect(await send(2)).toMatchObject({ updated: 0 });
});

it('não mexe em issue fechada, nem fecha a que saiu do roadmap', async () => {
  await send();
  github.get('T-01').closed = true;
  approve(({ fases }) => {
    fases[0]!.entra = [task('T-01', 'Criar as tabelas com índice.'), task('T-02', 'Usar o @angular/core na tela.')];
  });
  const view = await plan();
  expect(view.items.find((i) => i.key === 'T-01')?.action).toBe('fechada');
  expect(view.gone.map((i) => i.title)).toEqual(['T-03: Ligar os dois.']);
  expect(await send(2)).toMatchObject({ created: 0, updated: 0 });
  expect(github.get('T-01').title).toBe('T-01: Criar as tabelas.');
  expect(github.get('T-03').closed).toBe(false);
});

it('duas issues com o mesmo marcador: vale a mais antiga', async () => {
  await send();
  github.issues.push({ ...github.get('T-01'), number: 99, url: 'https://github.com/ana/loja/issues/99', title: 'cópia' });
  expect((await plan()).items.find((i) => i.key === 'T-01')?.url).toBe('https://github.com/ana/loja/issues/2');
});

it('recusa sem aprovação, com versão trocada depois da lista e com roadmap quebrado', async () => {
  approve(({ fases }) => (fases[0]!.entra = [task('T-01', 'A', ['T-02']), task('T-02', 'B', ['T-01'])]));
  await expect(plan()).rejects.toThrow(/círculo/);
  versions = [approval(2, 'h1')];
  await expect(send(1)).rejects.toThrow(/outra versão aprovada/);
  versions = [{ hash: 'h1', date: '', message: '' }];
  await expect(plan()).rejects.toThrow(/Aprove o roadmap/);
  expect(github.issues).toHaveLength(0);
});

it('lê o repositório como a pessoa cola', () => {
  for (const value of ['ana/loja', ' https://github.com/ana/loja ', 'https://github.com/ana/loja.git', 'git@github.com:ana/loja.git', 'https://github.com/ana/loja/'])
    expect(parseRepository(value)).toBe('ana/loja');
  for (const value of ['loja', '--web/x', 'ana/loja/issues', 'ana/..', 'ana/lo ja']) expect(parseRepository(value)).toBeNull();
});

it('se o commit do repositório escolhido falha, diz o que foi salvo, e enviar de novo refaz o commit', async () => {
  const commit = vi.spyOn(deps.commits, 'commit').mockRejectedValueOnce(new Error('preso'));
  await expect(send()).rejects.toThrow('A mudança foi salva, mas falta registrá-la no histórico do projeto (git). Nenhuma issue foi enviada: envie de novo para registrar e continuar. Motivo: preso.');
  expect(github.issues).toHaveLength(0);
  await send();
  expect(commit).toHaveBeenCalledTimes(2);
  expect(github.issues).toHaveLength(6);
});

it('com o git preso e o repositório já registrado, as issues são enviadas', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'lintel-issues-'));
  try {
    const git = new GitRepo(dir);
    await git.init({ anonymous: true });
    const real = new GitArtifactCommits({ check: async () => undefined });
    Object.assign(deps, { files: new FsArtifactFiles(), commits: { read: deps.commits.read, commit: real.commit.bind(real) } });
    deps.stages.stage = (async () => ({ dir, projectName: 'Loja', versions })) as unknown as typeof deps.stages.stage;
    writeFileSync(join(dir, '.git/index.lock'), '');
    await expect(send()).rejects.toThrow(/^A mudança foi salva, mas falta registrá-la/);
    expect(github.issues).toHaveLength(0);
    rmSync(join(dir, '.git/index.lock'));
    await send();
    expect(await git.log()).toHaveLength(1);

    github.issues = [];
    writeFileSync(join(dir, '.git/index.lock'), '');
    expect(await send()).toMatchObject({ created: 6 });
  } finally {
    rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
  }
});
