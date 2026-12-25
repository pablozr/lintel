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
  dir: string,
  report: Record<string, unknown>,
  checks: Record<string, boolean>,
): Promise<void> {
  const shots = process.env['LINTEL_SMOKE_SCREENSHOT'];
  const shot = async (name: string) => {
    if (!shots) return;
    await js(`document.querySelector('[data-testid="issues"]').scrollIntoView({ block: 'center' })`);
    await new Promise((resolve) => setTimeout(resolve, 500));
    writeFileSync(join(shots, `issues-${name}.png`), (await win.webContents.capturePage()).toPNG());
  };
  const click = (selector: string) => js(`(${waitForInRenderer})('${selector}').then((el) => { el.click(); return true; })`);
  const has = (selector: string) => js<boolean>(`(${waitForInRenderer})('${selector}', 10000).then(() => true, () => false)`);
  const git = new GitRepo(dir);
  const write = (path: string, text: string) => {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  };
  const save = async (message: string) => {
    await refreshStage({ files: new FsArtifactFiles() }, 'roadmap', dir, 'roadmap');
    await git.commitAll(message);
    // Sai da etapa e volta, para reler os arquivos.
    await js(`(async () => {
      const waitFor = ${waitForInRenderer};
      document.querySelectorAll('.trilho .passo')[2].click();
      await waitFor('.trilho .passo:nth-of-type(3)[aria-current]', 10000);
      document.querySelectorAll('.trilho .passo')[4].click();
      const painel = await waitFor('[data-testid="issues"]', 20000);
      painel.open = true;
    })()`);
  };
  const approve = async (by: string) => {
    await click('[data-testid="approve"]');
    await js(`(${waitForInRenderer})('[data-testid="approver-input"]').then((el) => {
      el.value = '${by}';
      el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    })`);
    // Pelo nome: a aprovação anterior continua na tela até esta entrar.
    return js<boolean>(`(async () => {
      for (let i = 0; i < 100; i++) {
        if (document.querySelector('[data-testid="approval"]')?.textContent.includes('Aprovada por ${by}')) return true;
        await new Promise((r) => setTimeout(r, 100));
      }
      return false;
    })()`);
  };
  const actions = () => js<string[]>(`[...document.querySelectorAll('[data-testid="issue-item"]')].map((e) => e.dataset.action)`);
  const count = async (action: string) => (await actions()).filter((a) => a === action).length;
  const text = (selector: string) => js<string>(`document.querySelector('${selector}')?.textContent.replace(/\\s+/g, ' ').trim() ?? ''`);

  win.setContentSize(1440, 900);
  for (const [path, content] of Object.entries({ ...FILES, ...WRITTEN })) write(path, content);
  await save('roadmap: exemplo');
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
  checks['botaoDizQuantas'] = (await text('[data-testid="issues-send"]')) === 'Criar 6';
  await shot('lista');

  await click('[data-testid="issues-send"]');
  checks['criou'] = (await has('[data-testid="issues-done"]')) && smokeIssues.issues.length === 6;
  const send = smokeIssues.issues.find((i) => i.title.startsWith('T-03'));
  checks['ligacoes'] = !!send?.parent && send.blockedBy.length === 1;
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
  await has('[data-testid="issues-done"]');
  checks['atualizouSemDuplicar'] = smokeIssues.issues.length === 6 && smokeIssues.issues.some((i) => i.title.includes('pendentes do dia'));
}
