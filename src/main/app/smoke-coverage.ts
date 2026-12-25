import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { BrowserWindow } from 'electron';
import { FsArtifactFiles, refreshStage } from '../modules/artifacts';
import { GitRepo } from '../platform/git';
import { silence } from './smoke-roadmap';

const MEETING = '2026-12-10-1400';
const SECONDS = 90;
const line = (start: number, text: string) => ({ inicioMs: start, fimMs: start + 4000, falante: 'sistema:0', trilha: 'sistema', texto: text, palavras: [] });

const FILES: Record<string, string> = {
  'requisitos/requisitos.yaml': `projeto: Pedidos
funcionais:
  - id: RF-01
    texto: Quando o cliente confirmar o pedido, o sistema deve enviar um e-mail de confirmação.
    criterios: ["Dado um pedido confirmado, o cliente recebe o e-mail em até 1 minuto."]
    origem: { reuniao: ${MEETING}, t: "00:10", falante: Helena }
`,
  [`reunioes/${MEETING}/meta.yaml`]: `id: ${MEETING}
mode: online
headphones: true
micLabel: Microfone
startedAt: 2026-12-10T14:00:00
endedAt: 2026-12-10T14:01:30
durationSec: ${SECONDS}
interrupted: false
`,
  [`reunioes/${MEETING}/transcricao.json`]: JSON.stringify({
    versao: 2,
    modelo: 'smoke',
    falantes: { 'sistema:0': 'Helena' },
    segmentos: [
      line(10_000, 'Quando o cliente confirma, ele tem que receber um e-mail.'),
      line(40_000, 'Todo mês eu mando a lista de pedidos para a contabilidade.'),
      line(65_000, 'Pedido parado há mais de um dia, alguém tem que me avisar.'),
    ],
  }),
};

/** O que a skill `cobertura` escreveria. */
const FOUND = `falas:
  - pedido: Avisar quando um pedido fica parado por mais de um dia.
    origem: { reuniao: ${MEETING}, t: "01:05", falante: Helena }
  - pedido: Mandar a lista de pedidos do mês para a contabilidade.
    origem: { reuniao: ${MEETING}, t: "00:40", falante: Helena }
`;

/** Descarta uma fala, volta atrás, pede a outra como requisito, vê a lista encolher e abre o áudio (ADR-0036). */
export async function coverageThroughUi(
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
  const count = (id: string) => js<number>(`document.querySelectorAll('[data-testid="${id}"]').length`);
  /** Espera a tela ficar com `expected` elementos. */
  const settles = async (id: string, expected: number) => {
    for (let i = 0; i < 100; i++) {
      if ((await count(id)) === expected) return true;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    return false;
  };
  const write = (path: string, text: string) => {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  };
  const git = new GitRepo(dir);
  const files = { files: new FsArtifactFiles() };
  /** Sai da etapa e volta, para reler os arquivos. */
  const openStage = async () => {
    await js(`(async () => {
      const waitFor = ${waitForInRenderer};
      document.querySelectorAll('.trilho .passo')[1].click();
      await waitFor('.trilho .passo:nth-of-type(2)[aria-current]', 10000);
      document.querySelectorAll('.trilho .passo')[2].click();
      const painel = await waitFor('[data-testid="coverage"]', 20000);
      painel.open = true;
    })()`);
  };
  const decided = () => readFileSync(join(dir, 'projeto', 'falas-sem-requisito.yaml'), 'utf8');

  win.setContentSize(1440, 900);
  for (const [path, text] of Object.entries(FILES)) write(path, text);
  for (const track of ['mic', 'sistema']) writeFileSync(join(dir, 'reunioes', MEETING, `${track}.wav`), silence(SECONDS));
  await refreshStage(files, 'requisitos', dir, 'requisitos');
  await git.commitAll('requisitos: exemplo');
  await openStage();
  checks['antesDeProcurar'] = (await count('coverage-count')) === 0 && (await count('coverage-search')) === 1;
  await shot('cobertura-inicio');

  write('requisitos/cobertura.yaml', FOUND);
  checks['checagemLimpa'] = (await refreshStage(files, 'requisitos', dir, 'cobertura')).problems.length === 0;
  await git.commitAll('requisitos: cobertura (exemplo)');
  await openStage();
  checks['lista'] = await settles('coverage-gap', 2);
  report['falas'] = await js(`[...document.querySelectorAll('[data-testid="coverage-gap"]')].map((e) => e.textContent.replace(/\\s+/g, ' ').trim())`);
  await shot('cobertura-lista');

  await click('[data-testid="coverage-dismiss"]');
  checks['descartou'] = (await settles('coverage-gap', 1)) && decided().includes('decisao: nao');
  const last = spawnSync('git', ['log', '-1', '--name-only', '--format='], { cwd: dir, encoding: 'utf8' }).stdout.trim();
  checks['commitSoDaDecisao'] = last === 'projeto/falas-sem-requisito.yaml';
  await click('[data-testid="coverage-undo"]');
  checks['voltou'] = await settles('coverage-gap', 2);

  await click('[data-testid="coverage-pick"]');
  await click('[data-testid="coverage-ask"]');
  checks['pediu'] = (await settles('coverage-asked', 1)) && decided().includes('decisao: criar');
  // O pedido fica no chat à espera do aviso de dados: o smoke não gasta assinatura.
  report['chat'] = await js(`[...document.querySelectorAll('textarea')].map((t) => t.value).find((t) => t.includes('/requisitos')) ?? ''`);
  checks['pedidoNoChat'] = String(report['chat']).includes(`reunião ${MEETING} 00:40`);
  await js(`[...document.querySelectorAll('dialog[open] button, [role="dialog"] button')].find((b) => /agora não|cancelar/i.test(b.textContent))?.click()`);
  await shot('cobertura-pedida');

  // O agente cria o item: a fala sai da lista sozinha.
  write(
    'requisitos/requisitos.yaml',
    `${FILES['requisitos/requisitos.yaml']}  - id: RF-02
    texto: O sistema deve enviar a lista de pedidos do mês à contabilidade.
    criterios: [A lista do mês chega à contabilidade.]
    origem: { reuniao: ${MEETING}, t: "00:40", falante: Helena }
`,
  );
  await refreshStage(files, 'requisitos', dir, 'requisitos');
  await git.commitAll('requisitos: exemplo 2');
  await openStage();
  checks['atendidaSaiu'] = await settles('coverage-gap', 1);

  await click('[data-testid="coverage-time"]');
  await js(`(${waitForInRenderer})('[data-testid="transcript-line"].citada', 20000).then(() => true)`);
  checks['abreAFala'] = (await js<string>(`document.querySelector('[data-testid="transcript-line"].citada').textContent`)).includes('parado');
}
