import { commitExample } from './smoke-fixture';
import { smokeUi } from './smoke-ui';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { BrowserWindow } from 'electron';
import { FsArtifactFiles, refreshStage, type IssueTracker } from '../modules/artifacts';
import { GitRepo } from '../platform/git';
import { FILES, WRITTEN } from './smoke-roadmap';

type Issue = Awaited<ReturnType<IssueTracker['list']>>[number];

/** O GitHub do smoke: guarda as issues na memória e diz que o repositório é público. */
class FakeIssues implements IssueTracker {
  readonly issues: Issue[] = [];
  repository = async (name: string) => ({ name, url: `https://github.com/${name}`, public: true });
  list = async (_repository: string, mark: string) => this.issues.filter((i) => i.body.includes(mark));
  create: IssueTracker['create'] = async (repository, issue) => {
    const number = this.issues.length + 1;
    const url = `https://github.com/${repository}/issues/${number}`;
    this.issues.push({ ...issue, number, url, closed: false });
    return url;
  };
  update: IssueTracker['update'] = async (url, { title, body, parent, block, unblock }) => {
    const issue = this.issues.find((i) => i.url === url)!;
    issue.title = title ?? issue.title;
    issue.body = body ?? issue.body;
    issue.parent = parent ?? issue.parent;
    issue.blockedBy = [...issue.blockedBy.filter((u) => !unblock.includes(u)), ...block];
  };
}
export const smokeIssues = new FakeIssues();

/** Aprova o roadmap, vê a lista, cria as issues, muda uma tarefa e exporta de novo sem duplicar (ADR-0038). */
export async function issuesThroughUi(
  win: BrowserWindow,
  js: <T>(code: string) => Promise<T>,
  waitForInRenderer: string,
  project: { id: string; dir: string },
  report: Record<string, unknown>,
  checks: Record<string, boolean>,
): Promise<void> {
  const { dir } = project;
  const { shot: capture, click, has, approve, reopen } = smokeUi(win, js, waitForInRenderer);
  const shot = (name: string) => capture(`issues-${name}`, '[data-testid="issues"]');
  const git = new GitRepo(dir);
  const write = (path: string, text: string) => {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  };
  const save = async (message: string, initial = false) => {
    await refreshStage({ files: new FsArtifactFiles() }, 'roadmap', dir, 'roadmap');
    if (initial) await commitExample(js, project, 'roadmap', message);
    else await git.commitAll(message);
    await reopen('roadmap', '[data-testid="deliver"]');
    await click('[data-testid="deliver"]');
    await click('[data-testid="deliver-issues"]');
    await has('[data-testid="issues"]');
  };
  const actions = () => js<string[]>(`[...document.querySelectorAll('[data-testid="issue-item"]')].map((e) => e.dataset.action)`);
  const count = async (action: string) => (await actions()).filter((a) => a === action).length;
  const text = (selector: string) => js<string>(`document.querySelector('${selector}')?.textContent.replace(/\\s+/g, ' ').trim() ?? ''`);

  win.setContentSize(1440, 900);
  for (const [path, content] of Object.entries({ ...FILES, ...WRITTEN })) write(path, content);
  await save('roadmap: exemplo', true);
  checks['semAprovacaoExplica'] = await has('[data-testid="issues-blocked"]');
  checks['aprovou'] = await approve('Marina');
  checks['pedeORepositorio'] = await has('[data-testid="issues-repo"]');

  await js(`(() => {
    const el = document.querySelector('[data-testid="issues-repo"]');
    el.value = 'https://github.com/loja/pedidos';
    el.dispatchEvent(new Event('input', { bubbles: true }));
  })()`);
  await click('[data-testid="issues-plan"]:not([disabled])');
  await has('[data-testid="issue-item"]');
  report['primeira'] = await actions();
  checks['listaAntesDeCriar'] = (await count('criar')) === 6 && smokeIssues.issues.length === 0;
  checks['avisaPublico'] = (await text('[data-testid="issues-public"]')).includes('loja/pedidos é público');
  checks['botaoDizQuantas'] = (await text('[data-testid="issues-send"]')) === 'Criar 6 issues';
  await shot('lista');

  await click('[data-testid="issues-send"]');
  checks['criou'] = (await has('[data-testid="issues-done"]')) && smokeIssues.issues.length === 6;
  const send = smokeIssues.issues.find((i) => i.title.startsWith('T-03'));
  const phase = smokeIssues.issues.find((i) => i.title.startsWith('Fase 1:'));
  const blocker = smokeIssues.issues.find((i) => i.title.startsWith('T-01'));
  checks['ligacoes'] = !!phase && !!blocker && send?.parent === phase.url && send.blockedBy.length === 1 && send.blockedBy[0] === blocker.url;
  await shot('feito');

  write('roadmap/roadmap.yaml', WRITTEN['roadmap/roadmap.yaml']!.replace('Montar o painel com os pendentes.', 'Montar o painel com os pendentes do dia.'));
  await save('roadmap: muda uma tarefa');
  checks['aprovouDeNovo'] = await approve('Helena');
  checks['lembraORepositorio'] = await js<boolean>(`(${waitForInRenderer})('[data-testid="issues-plan"]:not([disabled])', 10000).then(() => document.querySelector('[data-testid="issues-repo"]').value === 'loja/pedidos', () => false)`);
  await click('[data-testid="issues-plan"]:not([disabled])');
  await has('[data-testid="issue-item"]');
  report['segunda'] = await actions();
  checks['soUmaMuda'] = (await count('atualizar')) === 1 && (await count('igual')) === 5;
  await shot('segunda');
  await click('[data-testid="issues-send"]');
  checks['atualizouSemDuplicar'] = (await has('[data-testid="issues-done"]')) &&
    smokeIssues.issues.length === 6 && smokeIssues.issues.some((i) => i.title.startsWith('T-04') && i.title.includes('pendentes do dia'));
}
