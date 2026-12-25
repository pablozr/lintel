import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { app, type BrowserWindow } from 'electron';
import { FsArtifactFiles, refreshStage } from '../modules/artifacts';
import { GitRepo } from '../platform/git';
import { silence } from './smoke-roadmap';

const FIRST = '2026-12-10-1400';
const SECOND = '2026-12-17-1000';
const SECONDS = 90;
const SOURCE = 'requisitos/requisitos.yaml';
const line = (start: number, text: string) => ({ inicioMs: start, fimMs: start + 4000, falante: 'sistema:0', trilha: 'sistema', texto: text, palavras: [] });

const meeting = (id: string, lines: ReturnType<typeof line>[]): Record<string, string> => ({
  [`reunioes/${id}/meta.yaml`]: `id: ${id}
mode: online
headphones: true
micLabel: Microfone
startedAt: ${id.slice(0, 10)}T10:00:00
endedAt: ${id.slice(0, 10)}T10:01:30
durationSec: ${SECONDS}
interrupted: false
`,
  [`reunioes/${id}/transcricao.json`]: JSON.stringify({ versao: 2, modelo: 'smoke', falantes: { 'sistema:0': 'Helena' }, segmentos: lines }),
});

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
  dir: string,
  report: Record<string, unknown>,
  checks: Record<string, boolean>,
): Promise<void> {
  const shots = process.env['LINTEL_SMOKE_SCREENSHOT'];
  const shot = async (name: string) => {
    if (!shots) return;
    await new Promise((resolve) => setTimeout(resolve, 500));
    writeFileSync(join(shots, `${name}.png`), (await win.webContents.capturePage()).toPNG());
  };
  const click = (selector: string) => js(`(${waitForInRenderer})('${selector}').then((el) => { el.click(); return true; })`);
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
  const save = async (text: string, message: string) => {
    write(SOURCE, text);
    const { problems } = await refreshStage({ files: new FsArtifactFiles() }, 'requisitos', dir, 'requisitos');
    await git.commitAll(message);
    return problems;
  };
  /** Sai da etapa e volta, para reler os arquivos. */
  const openStage = () =>
    js(`(async () => {
      const waitFor = ${waitForInRenderer};
      document.querySelectorAll('.trilho .passo')[1].click();
      await waitFor('.trilho .passo:nth-of-type(2)[aria-current]', 10000);
      document.querySelectorAll('.trilho .passo')[2].click();
      await waitFor('[data-testid="coverage"]', 20000);
    })()`);
  const approve = async (by: string) => {
    await click('[data-testid="approve"]');
    await js(`(${waitForInRenderer})('[data-testid="approver-input"]').then((el) => {
      el.value = '${by}';
      el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    })`);
    return until(() => js<boolean>(`!!document.querySelector('[data-testid="approval"]')?.textContent.includes('Aprovada por ${by}')`));
  };

  win.setContentSize(1440, 900);
  for (const [path, text] of Object.entries(FILES)) write(path, text);
  for (const id of [FIRST, SECOND]) for (const track of ['mic', 'sistema']) writeFileSync(join(dir, 'reunioes', id, `${track}.wav`), silence(SECONDS));
  checks['checagemLimpa'] = (await save(APPROVED, 'requisitos: exemplo')).length === 0;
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

  await click('[data-testid="change-export"]');
  checks['pdfDosDois'] = await until(() => js<boolean>(`!!document.querySelector('[data-testid="change-saved"]')`));
  const pdf = join(dirname(app.getPath('userData')), 'smoke.pdf');
  checks['pdf'] = existsSync(pdf) && readFileSync(pdf).subarray(0, 5).toString() === '%PDF-';
  if (shots && existsSync(pdf)) copyFileSync(pdf, join(shots, 'mudanca.pdf'));

  // O cliente recusou o RF-01: ele volta ao que era, e o RN-01 continua na mudança.
  await click('[data-testid="change-withdraw"]');
  checks['tirouUm'] = (await shows(1)) && ((await items())[0]?.includes('RN-01') ?? false);
  const now = readFileSync(join(dir, SOURCE), 'utf8');
  checks['voltouAoAprovado'] = now.includes('e-mail de confirmação') && !now.includes('WhatsApp') && now.includes('R$ 5.000');
  checks['documentoAcompanhou'] = await until(() => js<boolean>(`!document.querySelector('app-markdown-view')?.textContent.includes('WhatsApp')`));

  checks['aprovouOPacote'] = await approve('Helena');
  checks['mudancaSome'] = await shows(0);
  const tag = (await git.annotatedTags('requisitos-aprovado-*')).find((t) => t.name === 'requisitos-aprovado-v2');
  const vigente = tag ? await git.fileAt(tag.commit, SOURCE) : null;
  checks['vigenteAtualizada'] = !!vigente?.includes('R$ 5.000') && ['RF-01', 'RF-02', 'RN-01'].every((id) => vigente.includes(`id: ${id}`));
  await shot('mudanca-aprovada');
}
