import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { app, type BrowserWindow } from 'electron';
import { FakeAgent } from '../modules/workflow';
import { GitRepo } from '../platform/git';
import type { Services } from './container';
import { ARCHITECTURE_FILES } from './smoke-architecture';
import { commitExample } from './smoke-fixture';
import { smokeUi } from './smoke-ui';

type Js = <T>(code: string) => Promise<T>;

/** Só aparecem no palpite: achá-los fora do banco é vazamento. */
const SECRET = 'Separados, com cofre azul';
const QUESTION = 'Os pedidos e as aprovações ficam no mesmo banco de dados?';
const ROUND = JSON.stringify([
  { pergunta: 'Quando o e-mail de confirmação sai?', opcoes: ['Na hora da venda', 'Logo depois, por uma fila'] },
  { pergunta: QUESTION, opcoes: [SECRET, 'Juntos'] },
  { pergunta: 'Onde o sistema vai rodar?', opcoes: ['Na nuvem', 'Num servidor da empresa', 'Nos dois'] },
]);

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** O palpite privado (ADR-0054): desligado, ligado, responder, pular, falhar, silenciar e apagar, com um provedor falso. */
export async function hunchThroughUi(
  win: BrowserWindow,
  js: Js,
  waitFor: string,
  project: { id: string; dir: string },
  services: Services,
  report: Record<string, unknown>,
  checks: Record<string, boolean>,
): Promise<void> {
  const { shot, click, has, text } = smokeUi(win, js, waitFor);
  const until = async (name: string, check: () => boolean | Promise<boolean>) => {
    for (let i = 0; i < 400; i++) {
      if (await check()) return;
      await sleep(50);
    }
    throw new Error(`palpite: ${name} não aconteceu`);
  };
  const shown = () => js<boolean>(`!!document.querySelector('[data-testid="hunch"]')`);
  const focused = () => js<string>(`document.activeElement?.dataset.testid ?? document.activeElement?.className ?? ''`);
  const active = () => services.workflow.chat.activeRun(project.id, 'arquitetura');

  const fake = new FakeAgent('claude', () => [{ type: 'esperar-cancelar' }]);
  fake.answer = () => [{ type: 'texto', text: ROUND }, { type: 'fim' }];
  services.workflow.agents.claude = fake;
  await js(`window.api.workflow.acceptConsent('claude')`);

  for (const path of ['requisitos/requisitos.yaml', 'requisitos/requisitos.md']) writeFileSync(join(project.dir, path), ARCHITECTURE_FILES[path]!);
  await commitExample(js, project, 'arquitetura', 'requisitos: exemplo');
  const openStage = () => js(`(${waitFor})('.trilho .passo:nth-of-type(4)').then((el) => { el.click(); return true; })`);
  const generate = async () => {
    const before = fake.runs.length;
    await js(`window.api.workflow.send({ projectId: ${JSON.stringify(project.id)}, stage: 'arquitetura', text: 'Gere a arquitetura.', provider: 'claude', skill: 'arquiteto' })`);
    await until('a geração', () => fake.runs.length > before);
  };
  const stop = async () => {
    const run = active();
    if (run) await js(`window.api.workflow.cancel(${JSON.stringify(run.id)})`);
    await until('parar a geração', () => !active());
  };
  const reopen = async () => {
    await js(`(${waitFor})('.trilho .passo:nth-of-type(3)').then((el) => { el.click(); return true; })`);
    await sleep(300);
    await openStage();
    await sleep(800);
  };

  await openStage();
  await generate();
  await sleep(1500);
  checks['desligadoDeInicio'] = fake.asks.length === 0 && !(await shown());
  await stop();

  await js(`window.api.settings.setHunches(true)`);
  await js(`document.querySelector('[data-testid="toggle-conversation"]').focus()`);
  await generate();
  checks['mostra'] = await has('[data-testid="hunch"]');
  report['foco'] = await focused();
  checks['naoRoubaFoco'] = report['foco'] === 'toggle-conversation';
  report['cartao'] = await text('[data-testid="hunch"]');
  checks['semContador'] = !/\d\s*(de|\/)\s*\d/.test(String(report['cartao']));
  await shot('palpite-cartao');

  const press = (selector: string) => js(`(${waitFor})(${JSON.stringify(selector)}).then((el) => { el.focus(); el.click(); return true; })`);
  // Clique duplo de verdade: o segundo cai na opção da pergunta seguinte, que ninguém leu.
  const at = await js<{ x: number; y: number }>(`(() => { const r = document.querySelector('[data-testid="hunch-option"]').getBoundingClientRect(); return { x: Math.round(r.x + 20), y: Math.round(r.y + r.height / 2) }; })()`);
  for (const clickCount of [1, 2]) {
    for (const type of ['mouseDown', 'mouseUp'] as const) win.webContents.sendInputEvent({ type, ...at, button: 'left', clickCount });
    await sleep(150);
  }
  await sleep(300);
  report['depoisDoCliqueDuplo'] = await text('[data-testid="hunch-question"]');
  checks['cliqueDuploRespondeUma'] = report['depoisDoCliqueDuplo'] === QUESTION;
  checks['focoSegue'] = (await focused()).startsWith('hunch');
  await reopen();
  checks['voltaSemPerguntarDeNovo'] = (await text('[data-testid="hunch-question"]')) === QUESTION && fake.asks.length === 1;
  await js(`[...document.querySelectorAll('[data-testid="hunch-option"]')].find((el) => el.textContent.trim() === ${JSON.stringify(SECRET)}).click()`);
  await until('a terceira pergunta', async () => (await text('[data-testid="hunch-question"]')).startsWith('Onde'));
  await shot('palpite-tres-opcoes');
  await press('[data-testid="hunch-skip"]');
  await until('pular', async () => !(await shown()));
  await reopen();
  checks['puladoNaoVolta'] = !(await shown()) && fake.asks.length === 1;
  checks['geracaoSegue'] = active()?.state === 'rodando';
  await shot('palpite-sem-cartao');
  checks['guardou'] = services.workflow.hunches.store.answered(project.id).map((h) => h.answer).join('|') === `Logo depois, por uma fila|${SECRET}`;
  await stop();

  const base = dirname(app.getPath('userData'));
  const leaks = () => filesWith(base, SECRET).filter((file) => !/lintel\.sqlite(-wal|-shm)?$/.test(file));
  report['vazou'] = leaks();
  checks['soNoBanco'] = leaks().length === 0 && filesWith(base, SECRET).length > 0;
  checks['foraDoGit'] = !JSON.stringify(await new GitRepo(project.dir).log()).includes(SECRET);
  checks['foraDosPedidos'] = !JSON.stringify(fake.runs).includes(SECRET);

  await click('[data-testid="open-settings"]');
  await js(`(${waitFor})('[data-testid="hunches-toggle"][aria-checked="true"]').then(() => true)`);
  await js(`document.querySelector('[data-secao="provedores"]').click()`);
  await sleep(300);
  await shot('palpite-configuracoes', '[data-testid="hunches-clear"]');
  await click('[data-testid="hunches-clear"]');
  await click('[data-testid="confirm-yes"]');
  await until('apagar', () => !services.workflow.hunches.store.answered(project.id).length);
  await sleep(300);
  report['restou'] = filesWith(base, SECRET);
  checks['apagouDoDisco'] = filesWith(base, SECRET).length === 0;

  await js(`[...document.querySelectorAll('app-sidebar button, app-sidebar a')].find((el) => el.textContent.includes('Projeto do smoke'))?.click()`);
  await openStage();
  fake.answer = () => [{ type: 'erro', message: 'limite do plano' }];
  await generate();
  await until('a chamada que falha', () => fake.asks.length === 2);
  await sleep(600);
  checks['falhaNaoAparece'] = !(await shown()) && active()?.state === 'rodando';
  await stop();

  fake.answer = () => [{ type: 'texto', text: ROUND }, { type: 'fim' }];
  await generate();
  await press('[data-testid="hunch-mute"]');
  await until('silenciar', async () => !(await shown()));
  await stop();
  await generate();
  await sleep(1000);
  checks['silenciado'] = !(await shown()) && fake.asks.length === 3;
  await stop();
}

/** Os arquivos da pasta do smoke que contêm o texto. */
function filesWith(root: string, needle: string): string[] {
  return readdirSync(root, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name))
    .filter((file) => {
      try {
        const bytes = readFileSync(file);
        return bytes.includes(needle) || bytes.includes(Buffer.from(needle, 'utf16le'));
      } catch {
        return false; // O Chromium mantém alguns arquivos dele trancados.
      }
    });
}
