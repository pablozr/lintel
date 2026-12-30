import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { app, type BrowserWindow } from 'electron';
import { FsArtifactFiles, refreshStage } from '../modules/artifacts';
import { GitRepo } from '../platform/git';
import { commitExample, line, meeting, SECONDS, silence } from './smoke-fixture';
import { smokeLogo } from './smoke-template';
import { smokeUi } from './smoke-ui';

const FIRST = '2026-12-10-1400';
const NEXT = '2026-12-17-1400';
const PHONE = 'O gerente aprova pelo celular ou só pelo computador?';
const PENDENCY = 'Levantar quantos pedidos entram por dia.';

const requirements = (questions: string) => `projeto: Pedidos
funcionais:
  - id: RF-01
    texto: Quando o cliente confirmar o pedido, o sistema deve enviar um e-mail de confirmação.
    criterios: ["Dado um pedido confirmado, o cliente recebe o e-mail em até 1 minuto."]
    origem: { reuniao: ${FIRST}, t: "00:10", falante: Helena }
perguntas:
${questions}`;

const PHONE_QUESTION = `  - id: PA-01
    pergunta: ${PHONE}
    origem: { reuniao: ${FIRST}, t: "00:40", falante: Helena }
`;
const DEADLINE_QUESTION = `  - id: PA-02
    pergunta: Qual o prazo de entrega combinado com o cliente?
`;

const FILES: Record<string, string> = {
  'requisitos/requisitos.yaml': requirements(PHONE_QUESTION + DEADLINE_QUESTION),
  'requisitos/cobertura.yaml': `falas:
  - pedido: Avisar quando um pedido fica parado por mais de um dia.
    origem: { reuniao: ${FIRST}, t: "01:05", falante: Helena }
`,
  [`ata/${FIRST}.md`]: `# Ata\n\n## Pendências\n\n- **P1.** ${PENDENCY} Responsável: Helena. Prazo: não definido. \`00:10\`\n`,
  ...meeting(FIRST, [
    line(10_000, 'Quando o cliente confirma, ele tem que receber um e-mail.'),
    line(40_000, 'Não sei se o gerente aprova pelo celular.'),
    line(65_000, 'Pedido parado há mais de um dia, alguém tem que me avisar.'),
  ]),
};

/** 15 itens do tamanho que uma reunião de verdade deixa em aberto, e a marca do projeto. */
const FULL: Record<string, string> = {
  'requisitos/requisitos.yaml': requirements(
    [
      'O gerente precisa aprovar também os pedidos remarcados pelo cliente depois da confirmação, ou só os novos?',
      'Qual é o prazo que o cliente aceita entre a confirmação do pedido e a emissão da nota fiscal?',
      'A contabilidade recebe a lista do mês por e-mail ou entra no sistema para baixar a planilha?',
      'Quando o pagamento falha, o pedido é cancelado na hora ou fica em espera por alguns dias?',
      'Quem pode alterar o limite de R$ 1.000,00 que exige aprovação, e a mudança vale para pedidos já abertos?',
      'O histórico de pedidos dos últimos cinco anos precisa ser importado da planilha atual?',
      'Existe desconto por volume que o vendedor possa aplicar sem passar pelo gerente?',
      'Os avisos de pedido parado vão para um responsável só ou para a equipe inteira do turno?',
    ]
      .map((question, i) => `  - id: PA-${i + 1}\n    pergunta: "${question}"\n    origem: { reuniao: ${FIRST}, t: "00:40", falante: Helena }\n`)
      .join(''),
  ),
  'requisitos/cobertura.yaml': `falas:
  - pedido: Avisar o responsável quando um pedido fica parado por mais de um dia útil.
    origem: { reuniao: ${FIRST}, t: "01:05", falante: Helena }
  - pedido: Permitir anexar o comprovante de pagamento no próprio pedido, pelo celular.
    origem: { reuniao: ${FIRST}, t: "00:40", falante: Helena }
  - pedido: Mostrar ao cliente em que etapa o pedido está, sem precisar ligar para a loja.
    origem: { reuniao: ${NEXT}, t: "00:10", falante: Helena }
`,
  [`ata/${NEXT}.md`]: `# Ata

## Pendências

- **P1.** Levantar quantos pedidos entram por dia e qual é o pico no fim do ano. Responsável: Helena. Prazo: sexta. \`00:10\`
- **P2.** Mandar um exemplo da planilha que a contabilidade recebe hoje. Responsável: Marina. Prazo: não definido.
- **P3.** Confirmar com o financeiro se o boleto continua como forma de pagamento. Responsável: Helena. Prazo: 20/12.
- **P4.** Marcar uma visita para acompanhar a separação dos pedidos no depósito. Responsável: Marina. Prazo: janeiro.
`,
  'modelo/documento.yaml': 'empresa: Acme Sistemas\nlogotipo: logotipo.png\ncor: "#146e58"\nrodape: "Confidencial: uso do cliente"\n',
};

/**
 * Monta a pauta, chega uma reunião que responde uma pergunta, marca uma pendência à mão e copia; depois
 * exporta em PDF, com poucos itens e com a página cheia (ADR-0043).
 */
export async function agendaThroughUi(
  win: BrowserWindow,
  js: <T>(code: string) => Promise<T>,
  waitForInRenderer: string,
  project: { id: string; dir: string },
  report: Record<string, unknown>,
  checks: Record<string, boolean>,
): Promise<void> {
  const { dir } = project;
  const { shot, shots, click, reopen } = smokeUi(win, js, waitForInRenderer);
  const items = () =>
    js<{ text: string; status: string }[]>(
      `[...document.querySelectorAll('[data-testid="agenda-item"]')].map((e) => ({ text: e.querySelector('.texto').textContent.trim(), status: e.dataset.status }))`,
    );
  /** Espera a tela mostrar o que `ready` pede. */
  const settles = async (ready: (found: { text: string; status: string }[]) => boolean) => {
    for (let i = 0; i < 100; i++) {
      if (ready(await items())) return true;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    return false;
  };
  const status = (found: { text: string; status: string }[], start: string) => found.find((i) => i.text.startsWith(start))?.status;
  const write = (files: Record<string, string>) => {
    for (const [path, text] of Object.entries(files)) {
      mkdirSync(dirname(join(dir, path)), { recursive: true });
      writeFileSync(join(dir, path), text);
    }
  };
  const sound = (id: string) => {
    for (const track of ['mic', 'sistema']) writeFileSync(join(dir, 'reunioes', id, `${track}.wav`), silence(SECONDS));
  };
  const git = new GitRepo(dir);
  const files = { files: new FsArtifactFiles() };
  /** A tela relê a pauta assim que o arquivo muda, antes do commit: espera o app terminar. */
  const idle = () => js(`(${waitForInRenderer})('[data-testid="agenda-build"]:not(:disabled)', 30000).then(() => true)`);
  const openStage = () => reopen('requisitos', '[data-testid="agenda"]', true);
  const lastCommit = () => spawnSync('git', ['log', '-1', '--name-only', '--format='], { cwd: dir, encoding: 'utf8' }).stdout.trim();

  win.setContentSize(1440, 900);
  write(FILES);
  sound(FIRST);
  await refreshStage(files, 'requisitos', dir, 'requisitos');
  await commitExample(js, project, 'requisitos', 'requisitos: exemplo');
  await openStage();

  await click('[data-testid="agenda-build"]');
  checks['montou'] = await settles((found) => found.length === 4 && found.every((i) => i.status === 'aberto'));
  await idle();
  checks['commitSoDaPauta'] = lastCommit() === 'projeto/pauta.yaml';
  report['pauta'] = await js(`[...document.querySelectorAll('[data-testid="agenda-item"]')].map((e) => e.textContent.replace(/\\s+/g, ' ').trim())`);
  await shot('pauta-montada', '[data-testid="agenda"]');

  // A reunião seguinte responde a pergunta do celular, e o agente a tira dos requisitos.
  write({ ...meeting(NEXT, [line(10_000, 'O gerente aprova pelo celular, sim.')]), 'requisitos/requisitos.yaml': requirements(DEADLINE_QUESTION) });
  sound(NEXT);
  await refreshStage(files, 'requisitos', dir, 'requisitos');
  await git.commitAll('requisitos: exemplo 2');
  await openStage();
  checks['respondida'] = await settles((found) => status(found, PHONE) === 'respondido' && status(found, 'Qual o prazo') === 'aberto');

  await js(`[...document.querySelectorAll('[data-testid="agenda-item"]')].find((e) => e.textContent.includes(${JSON.stringify(PENDENCY)})).querySelector('[data-testid="agenda-mark"]').click()`);
  checks['marcouAMao'] = (await settles((found) => status(found, PENDENCY) === 'resolvido')) && readFileSync(join(dir, 'projeto', 'pauta.yaml'), 'utf8').includes('estado: resolvido');
  await idle();
  await shot('pauta-conferida', '[data-testid="agenda"]');

  await js(`Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (text) => { window.__copiado = text; } } })`);
  await click('[data-testid="agenda-copy"]');
  await new Promise((resolve) => setTimeout(resolve, 200));
  const copied = await js<string>(`window.__copiado ?? ''`);
  report['copiado'] = copied;
  checks['copiou'] = copied.startsWith('# Pauta da próxima reunião') && copied.includes('Qual o prazo') && !copied.includes(PHONE) && !copied.includes(PENDENCY);

  await click('[data-testid="agenda-build"]');
  checks['remontou'] = await settles((found) => found.length === 2 && found.every((i) => i.status === 'aberto'));
  await idle();

  await click('[data-testid="agenda-time"]');
  await js(`(${waitForInRenderer})('[data-testid="transcript-line"].citada', 20000).then(() => true)`);
  checks['abreAFala'] = (await js<string>(`document.querySelector('[data-testid="transcript-line"].citada').textContent`)).includes('parado');

  const pdf = join(dirname(app.getPath('userData')), 'smoke.pdf');
  /** Exporta pela tela e devolve quantas páginas o PDF tem; 0 se o arquivo não é um PDF. */
  const exportPdf = async (name: string) => {
    rmSync(pdf, { force: true });
    await click('[data-testid="agenda-export"]:not(:disabled)');
    await js(`(${waitForInRenderer})('[data-testid="agenda-saved"]', 30000).then(() => true)`);
    const bytes = readFileSync(pdf);
    if (shots) copyFileSync(pdf, join(shots, `${name}.pdf`));
    return bytes.subarray(0, 5).toString() === '%PDF-' ? (bytes.toString('latin1').match(/\/Type\s*\/Page\b/g)?.length ?? 0) : 0;
  };

  await openStage();
  const state = () => ['rev-parse HEAD', 'status --porcelain'].map((args) => spawnSync('git', args.split(' '), { cwd: dir, encoding: 'utf8' }).stdout).join('');
  const before = state();
  checks['exportou'] = (await exportPdf('pauta-curta')) === 1;
  checks['exportarNaoGravou'] = state() === before;

  rmSync(join(dir, 'projeto', 'pauta.yaml'));
  mkdirSync(join(dir, 'modelo'), { recursive: true });
  writeFileSync(join(dir, 'modelo', 'logotipo.png'), smokeLogo());
  write(FULL);
  await openStage();
  await click('[data-testid="agenda-build"]:not(:disabled)');
  checks['quinzeItens'] = await settles((found) => found.length === 15);
  report['paginas'] = await exportPdf('pauta-cheia');
  checks['umaPagina'] = report['paginas'] === 1;
  await shot('pauta-exportada', '[data-testid="agenda"] .pe');
}
