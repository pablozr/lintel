import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { app, type BrowserWindow } from 'electron';
import { FakeAgent } from '../modules/workflow';
import { openDatabase } from '../platform/db';
import { GitRepo } from '../platform/git';
import type { Services } from './container';
import { ARCHITECTURE_FILES } from './smoke-architecture';
import { commitExample } from './smoke-fixture';
import { smokeUi } from './smoke-ui';

type Js = <T>(code: string) => Promise<T>;

/** Só aparecem no palpite: achá-los fora do banco é vazamento. */
const SECRET = 'Separados no cofre azul';
const QUESTION = 'Como os pedidos e as aprovações ficam guardados?';
const ROUND = JSON.stringify([
  { pergunta: 'Quando o e-mail de confirmação sai?', opcoes: ['Na hora da venda', 'Depois por uma fila'] },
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
  const notice = () => js<string>(`document.querySelector('[data-testid="hunch-notice"][role="status"]')?.textContent ?? ''`);
  const announced = await notice();
  checks['avisaLeitorDeTela'] = announced.includes('opcional');

  // O caminho comum: janela mínima com a Conversa aberta, sem a doca embaixo do cartão.
  const size = win.getContentSize() as [number, number];
  win.setContentSize(1100, 700);
  await click('[data-testid="toggle-conversation"]');
  await sleep(500);
  report['folga'] = await js<{ embaixo: number; doca: boolean }>(`(() => {
    const bottom = (el) => el.getBoundingClientRect().bottom;
    return { embaixo: Math.round(innerHeight - bottom(document.querySelector('[data-testid="hunch"]'))), doca: !!document.querySelector('[data-testid="dock"]') };
  })()`);
  const room = report['folga'] as { embaixo: number; doca: boolean };
  checks['respiraSemDoca'] = !room.doca && room.embaixo >= 16;
  await shot('palpite-1100-conversa');
  await click('[data-testid="toggle-conversation"]');
  win.setContentSize(...size);
  await sleep(500);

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
  checks['avisaUmaVez'] = (await notice()) === announced;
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
  checks['guardou'] = services.workflow.hunches.store.answered(project.id).map((h) => h.answer).join('|') === `Depois por uma fila|${SECRET}`;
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
  const clear = async () => {
    await click('[data-testid="hunches-clear"]');
    await click('[data-testid="confirm-yes"]');
  };
  const page = () => js<string>(`document.querySelector('app-settings-view').innerText`);
  const reader = openDatabase(String(services.db.prepare('PRAGMA database_list').get()!['file']));
  reader.exec('BEGIN; SELECT count(*) FROM hunch_rounds');
  await clear();
  await until('o aviso de banco ocupado', async () => (await page()).includes('uma cópia pode ter ficado no disco'));
  checks['ocupadoDizAVerdade'] = filesWith(base, SECRET).length > 0;
  await shot('palpite-apagar-ocupado', '[data-testid="hunches-clear"]');
  reader.exec('COMMIT');
  reader.close();
  await clear();
  await until('o aviso de apagado', async () => (await page()).includes('Palpites apagados.'));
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
