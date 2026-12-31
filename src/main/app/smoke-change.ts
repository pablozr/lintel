import { commitExample, line, meeting, SECONDS, silence } from './smoke-fixture';
import { smokeUi } from './smoke-ui';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { app, type BrowserWindow } from 'electron';
import { FsArtifactFiles, refreshStage } from '../modules/artifacts';
import { GitRepo } from '../platform/git';

const FIRST = '2026-12-10-1400';
const SECOND = '2026-12-17-1000';
const SOURCE = 'requisitos/requisitos.yaml';
const FILES: Record<string, string> = {
  ...meeting(FIRST, [
    line(10_000, 'Quando o cliente confirma, ele tem que receber um e-mail.'),
    line(40_000, 'Todo mês eu mando a lista de pedidos para a contabilidade.'),
    line(65_000, 'Pedido acima de mil reais precisa do gerente.'),
  ]),
  ...meeting(SECOND, [
    line(15_000, 'O e-mail de confirmação pode virar mensagem no WhatsApp, ninguém lê e-mail.'),
    line(50_000, 'O limite do gerente subiu, agora é acima de cinco mil reais.'),
  ]),
};

const item = (id: string, text: string, criterion: string, at: string, t: string) => `  - id: ${id}
    texto: ${text}
    criterios: ["${criterion}"]
    origem: { reuniao: ${at}, t: "${t}", falante: Helena }
`;
const LIST = item('RF-02', 'O sistema deve enviar a lista de pedidos do mês à contabilidade.', 'A lista do mês chega à contabilidade.', FIRST, '00:40');
const yaml = (confirm: string, limit: string) => `projeto: Pedidos\nfuncionais:\n${confirm}${LIST}regras:\n${limit}`;

const APPROVED = yaml(
  item('RF-01', 'Quando o cliente confirmar o pedido, o sistema deve enviar um e-mail de confirmação.', 'O cliente recebe o e-mail em até 1 minuto.', FIRST, '00:10'),
  item('RN-01', 'Pedido acima de R$ 1.000 precisa de aprovação do gerente.', 'Um pedido de R$ 1.000,01 espera o gerente.', FIRST, '01:05'),
);
/** O que a skill `requisitos` escreveria depois da segunda reunião. */
const CHANGED = yaml(
  item('RF-01', 'Quando o cliente confirmar o pedido, o sistema deve enviar uma mensagem no WhatsApp.', 'O cliente recebe a mensagem em até 1 minuto.', SECOND, '00:15'),
  item('RN-01', 'Pedido acima de R$ 5.000 precisa de aprovação do gerente.', 'Um pedido de R$ 5.000,01 espera o gerente.', SECOND, '00:50'),
);

/** Aprova os requisitos, muda dois numa segunda reunião, tira um, exporta o PDF da mudança e aprova o pacote (ADR-0037). */
export async function changeThroughUi(
  win: BrowserWindow,
  js: <T>(code: string) => Promise<T>,
  waitForInRenderer: string,
  project: { id: string; dir: string },
  printer: import('./container').Services['artifacts']['printer'],
  report: Record<string, unknown>,
  checks: Record<string, boolean>,
): Promise<void> {
  const { dir } = project;
  const { shot, click, approve, reopen, shots } = smokeUi(win, js, waitForInRenderer);
  const until = async (check: () => Promise<boolean>) => {
    for (let i = 0; i < 100; i++) {
      if (await check()) return true;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    return false;
  };
  const items = () =>
    js<string[]>(`[...document.querySelectorAll('[data-testid="change-item"]')].map((e) => e.textContent.replace(/\\s+/g, ' ').trim())`);
  const shows = (count: number) => until(async () => (await items()).length === count);
  const write = (path: string, text: string) => {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  };
  const git = new GitRepo(dir);
  const save = async (text: string, message: string, initial = false) => {
    write(SOURCE, text);
    const { problems } = await refreshStage({ files: new FsArtifactFiles() }, 'requisitos', dir, 'requisitos');
    if (initial) await commitExample(js, project, 'requisitos', message);
    else await git.commitAll(message);
    return problems;
  };
  const openStage = () => reopen('requisitos', '[data-testid="coverage"]');
  win.setContentSize(1440, 900);
  for (const [path, text] of Object.entries(FILES)) write(path, text);
  for (const id of [FIRST, SECOND]) for (const track of ['mic', 'sistema']) writeFileSync(join(dir, 'reunioes', id, `${track}.wav`), silence(SECONDS));
  checks['checagemLimpa'] = (await save(APPROVED, 'requisitos: exemplo', true)).length === 0;
  await openStage();
  checks['semAprovacaoNaoHaMudanca'] = (await items()).length === 0;
  checks['aprovouAPrimeira'] = await approve('Marina');

  checks['checagemLimpaDepois'] = (await save(CHANGED, 'requisitos: segunda reunião')).length === 0;
  await openStage();
  checks['mostraOsDois'] = await shows(2);
  const shown = await items();
  report['mudanca'] = shown;
  checks['antesDepoisEFala'] = ['e-mail de confirmação', 'mensagem no WhatsApp', 'ninguém lê e-mail'].every((t) => shown[0]?.includes(t));
  await shot('mudanca-itens');

  // Confere o documento entregue ao printToPDF e os mesmos bytes no destino.
  const print = printer.print;
  let documentHtml = '';
  let printed = Buffer.alloc(0);
  printer.print = async (html, footer) => {
    documentHtml = html;
    printed = Buffer.from(await print.call(printer, html, footer));
    return printed;
  };
  await click('[data-testid="change-export"]');
  checks['pdfDosDois'] = await until(() => js<boolean>(`!!document.querySelector('[data-testid="change-saved"]')`));
  const pdf = join(dirname(app.getPath('userData')), 'smoke.pdf');
  printer.print = print;
  checks['pdf'] = existsSync(pdf) && printed.subarray(0, 5).toString() === '%PDF-' && printed.equals(readFileSync(pdf));
  checks['conteudoPdf'] = ['RF-01', 'RN-01', 'WhatsApp', 'e-mail de confirmação', '1.000', '5.000', 'ninguém lê e-mail', 'cinco mil reais']
    .every((part) => documentHtml.replace(/<\/?(del|ins)>/g, '').includes(part)) && !documentHtml.includes('RF-02') && !documentHtml.includes('contabilidade');
  const body = documentHtml.slice(documentHtml.indexOf('<main>'));
  report['palavrasPdf'] = body.match(/<(del|ins)>.*?<\/\1>/g);
  checks['palavrasPdf'] = ['<del>1.000</del>', '<ins>5.000</ins>'].every((mark) => body.includes(mark));
  if (shots && existsSync(pdf)) copyFileSync(pdf, join(shots, 'mudanca.pdf'));

  // O cliente recusou o RF-01: ele volta ao que era, e o RN-01 continua na mudança.
  await click('[data-testid="change-withdraw"]');
  checks['tirouUm'] = (await shows(1)) && ((await items())[0]?.includes('RN-01') ?? false);
  const now = readFileSync(join(dir, SOURCE), 'utf8');
  checks['voltouAoAprovado'] = now.includes('e-mail de confirmação') && !now.includes('WhatsApp') && now.includes('R$ 5.000');
  checks['documentoAcompanhou'] = await until(() => js<boolean>(`(() => {
    const text = document.querySelector('app-markdown-view')?.textContent;
    return !!text && text.includes('e-mail de confirmação') && text.includes('5.000') && !text.includes('WhatsApp');
  })()`));

  checks['aprovouOPacote'] = await approve('Helena');
  checks['mudancaSome'] = await shows(0);
  const tag = (await git.annotatedTags('requisitos-aprovado-*')).find((t) => t.name === 'requisitos-aprovado-v2');
  const vigente = tag ? await git.fileAt(tag.commit, SOURCE) : null;
  checks['vigenteAtualizada'] = !!vigente?.includes('R$ 5.000') && ['RF-01', 'RF-02', 'RN-01'].every((id) => vigente.includes(`id: ${id}`));
  await shot('mudanca-aprovada');
}
