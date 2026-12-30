import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { BrowserWindow } from 'electron';
import { FsArtifactFiles, refreshStage } from '../modules/artifacts';
import { GitRepo } from '../platform/git';
import { commitExample, line, meeting, SECONDS, silence } from './smoke-fixture';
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

/** Monta a pauta, chega uma reunião que responde uma pergunta, marca uma pendência à mão e copia (ADR-0043). */
export async function agendaThroughUi(
  win: BrowserWindow,
  js: <T>(code: string) => Promise<T>,
  waitForInRenderer: string,
  project: { id: string; dir: string },
  report: Record<string, unknown>,
  checks: Record<string, boolean>,
): Promise<void> {
  const { dir } = project;
  const { shot, click, reopen } = smokeUi(win, js, waitForInRenderer);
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
  await shot('pauta-conferida', '[data-testid="agenda"]');

  await js(`Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (text) => { window.__copiado = text; } } })`);
  await click('[data-testid="agenda-copy"]');
  await new Promise((resolve) => setTimeout(resolve, 200));
  const copied = await js<string>(`window.__copiado ?? ''`);
  report['copiado'] = copied;
  checks['copiou'] = copied.startsWith('# Pauta da próxima reunião') && copied.includes('Qual o prazo') && !copied.includes(PHONE) && !copied.includes(PENDENCY);

  await click('[data-testid="agenda-build"]');
  checks['remontou'] = await settles((found) => found.length === 2 && found.every((i) => i.status === 'aberto'));

  await click('[data-testid="agenda-time"]');
  await js(`(${waitForInRenderer})('[data-testid="transcript-line"].citada', 20000).then(() => true)`);
  checks['abreAFala'] = (await js<string>(`document.querySelector('[data-testid="transcript-line"].citada').textContent`)).includes('parado');
}
