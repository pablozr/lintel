import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { app, type BrowserWindow } from 'electron';
import { FakeAgent } from '../modules/workflow';
import { openDatabase } from '../platform/db';
import { GitRepo } from '../platform/git';
import type { Services } from './container';
import { ARCHITECTURE_FILES, WHOLE } from './smoke-architecture';
import { commitExample } from './smoke-fixture';
import { smokeUi } from './smoke-ui';

type Js = <T>(code: string) => Promise<T>;

/** Só aparecem no palpite: achá-los fora do banco é vazamento. */
const SECRET = 'Separados no cofrinho';
const EMAIL = 'Quando o e-mail de confirmação sai?';
const QUESTION = 'Como os pedidos e as aprovações ficam guardados?';
const ROUND = JSON.stringify([
  { pergunta: EMAIL, opcoes: ['Na hora', 'Depois por uma fila'] },
  { pergunta: QUESTION, opcoes: [SECRET, 'Juntos'] },
  { pergunta: 'Onde o sistema vai rodar?', opcoes: ['Na nuvem', 'Num servidor da empresa', 'Nos dois'] },
]);
const LINKS = JSON.stringify([
  { pergunta: 'P1', decisao: 'D-01' },
  { pergunta: 'P2', decisao: 'D-02' },
  { pergunta: 'P3', decisao: 'nenhuma' },
]);
/** Como a linha aparece: o palpite e a pergunta que a pessoa respondeu. */
const line = (answer: string, question: string) => `Seu palpite: ${answer} | Você respondeu a: ${question}`;
const LINE_TEXT = `((el) => el.firstChild.textContent.trim() + ' | ' + el.querySelector('[data-testid="decision-hunch-question"]').textContent.trim())`;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** O palpite privado (ADR-0054): desligado, ligado, responder, pular, ligar à decisão, ver ao lado dela, exportar, falhar, silenciar e apagar, com um provedor falso. */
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
  const isLink = (ask: { prompt: string }) => ask.prompt.includes('"decisoes"');
  fake.answer = (ask) => [{ type: 'texto', text: isLink(ask) ? LINKS : ROUND }, { type: 'fim' }];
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

  const architecture = Object.keys(ARCHITECTURE_FILES).filter((path) => path.startsWith('arquitetura/'));
  for (const path of architecture) {
    mkdirSync(dirname(join(project.dir, path)), { recursive: true });
    writeFileSync(join(project.dir, path), ARCHITECTURE_FILES[path]!);
  }
  await new GitRepo(project.dir).commitAll('arquitetura: exemplo');
  const beside = async () => {
    await click('[data-testid="arch-view-decisoes"]');
    await has('[data-testid="decision"]');
    await sleep(500);
    return js<Record<string, string>>(`(() => {
      const found = {};
      for (const el of document.querySelectorAll('[data-testid="decision"]')) {
        el.open = true;
        const line = el.querySelector('[data-testid="decision-hunch"]');
        if (line) found[el.querySelector('.codigo').textContent] = ${LINE_TEXT}(line);
      }
      return found;
    })()`);
  };
  await reopen();
  checks['semLigacaoNaoMostra'] = Object.keys(await beside()).length === 0 && fake.asks.length === 1;
  // A arquitetura termina com a tela aberta: a linha aparece sem a pessoa sair e voltar.
  await generate();
  await stop();
  await until('a linha ao lado da decisão', async () => Object.keys(await beside()).length === 2);
  report['aoLado'] = await beside();
  checks['aoLadoDaDecisao'] = JSON.stringify(report['aoLado']) === JSON.stringify({ 'D-01': line('Depois por uma fila', EMAIL), 'D-02': line(SECRET, QUESTION) });
  const link = fake.asks.at(-1)!.prompt;
  report['pedidoDaLigacao'] = link;
  checks['mandaSoAsPerguntas'] = fake.asks.length === 2 && isLink({ prompt: link }) && [EMAIL, QUESTION, 'Onde o sistema vai rodar?'].every((q) => link.includes(q)) && !['Na hora', 'Depois por uma fila', 'cofrinho', 'Juntos', 'Na nuvem'].some((option) => link.includes(option));
  report['ordem'] = await js<string>(`(() => {
    const d = document.querySelector('[data-testid="decision-hunch"]').closest('details');
    return [...d.querySelectorAll('[data-testid]')].map((el) => el.dataset.testid).filter((id, i, all) => id !== all[i - 1]).join(' ');
  })()`);
  checks['antesDaEscolha'] = report['ordem'] === 'decision-option decision-hunch decision-hunch-question decision-chosen decision-changes';
  await shot('palpite-ao-lado', '[data-testid="decision-hunch"]');
  win.setContentSize(1100, 700);
  await click('[data-testid="arch-view-diagrama"]');
  await js(`(async () => {
    const waitFor = ${waitFor};
    ${WHOLE};
    (await waitFor('[data-node="banco"]')).dispatchEvent(new MouseEvent('click', { bubbles: true }));
    return true;
  })()`);
  checks['noPainelDaCaixa'] = (await js<string>(`(${waitFor})('[data-testid="architecture-details"] [data-testid="decision-hunch"]').then(${LINE_TEXT})`)) === line(SECRET, QUESTION);
  await shot('palpite-painel-1100', '[data-testid="architecture-details"] [data-testid="decision-hunch"]');

  // Tudo o que sai do app com a linha na tela: o diagrama, o documento e um pedido ao agente.
  const base = dirname(app.getPath('userData'));
  for (const format of ['svg', 'pdf']) {
    rmSync(join(base, `smoke.${format}`), { force: true });
    await js(`(${waitFor})('[data-testid="diagram-export-${format}"]').then((el) => { el.click(); return true; })`);
    await until(`exportar o diagrama em ${format}`, () => existsSync(join(base, `smoke.${format}`)));
  }
  report['pdf'] = await js(`window.api.artifacts.exportPdf(${JSON.stringify(project.id)}, 'arquitetura', 'arquitetura.md')`);
  checks['exportouComALinha'] = !!report['pdf'] && readFileSync(join(base, 'smoke.svg'), 'utf8').startsWith('<svg');
  win.setContentSize(...size);
  await generate();
  await stop();
  await sleep(500);
  checks['umaChamadaPorVersao'] = fake.asks.length === 2;

  await js(`window.api.settings.setHunches(false)`);
  await reopen();
  checks['desligadoNaoMostra'] = Object.keys(await beside()).length === 0;
  await js(`window.api.settings.setHunches(true)`);
  await reopen();
  checks['ligadoVolta'] = Object.keys(await beside()).length === 2;

  const leaks = () => filesWith(base, SECRET).filter((file) => !/lintel\.sqlite(-wal|-shm)?$/.test(file));
  report['vazou'] = leaks();
  checks['soNoBanco'] = leaks().length === 0 && filesWith(base, SECRET).length > 0;
  checks['foraDoGit'] = !JSON.stringify(await new GitRepo(project.dir).log()).includes(SECRET);
  checks['foraDosPedidos'] = !JSON.stringify([fake.runs, fake.asks]).includes(SECRET);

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
  checks['apagadoSomeDaDecisao'] = Object.keys(await beside()).length === 0;
  await shot('palpite-apagado-sem-linha');
  // Com a arquitetura pronta não há pergunta: sai do projeto para as próximas gerações.
  for (const path of architecture) rmSync(join(project.dir, path));
  await new GitRepo(project.dir).commitAll('arquitetura: sai o exemplo');
  fake.answer = () => [{ type: 'erro', message: 'limite do plano' }];
  await generate();
  await until('a chamada que falha', () => fake.asks.length === 3);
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
  checks['silenciado'] = !(await shown()) && fake.asks.length === 4;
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
