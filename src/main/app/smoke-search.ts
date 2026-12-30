import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { BrowserWindow } from 'electron';
import { line, meeting, SECONDS, silence } from './smoke-fixture';
import { smokeUi } from './smoke-ui';

const MARCH = '2026-03-10-1000';
const TARGET = 40;
const SPOKEN = 'O desconto de março fica em dez por cento.';

/** Do início do app, acha na paleta uma fala de março, escolhe pelo teclado e confere onde a transcrição abriu. */
export async function searchThroughUi(
  win: BrowserWindow,
  js: <T>(code: string) => Promise<T>,
  waitForInRenderer: string,
  project: { dir: string },
  report: Record<string, unknown>,
  checks: Record<string, boolean>,
): Promise<void> {
  const { shot, click } = smokeUi(win, js, waitForInRenderer);
  const set = (selector: string, value: string, event: string) =>
    js(`(${waitForInRenderer})('${selector}').then((el) => { el.value = ${JSON.stringify(value)}; el.dispatchEvent(new Event('${event}')); })`);
  const until = (condition: string) =>
    js<boolean>(`(async () => {
      for (let i = 0; i < 100; i++) { if (${condition}) return true; await new Promise((r) => setTimeout(r, 100)); }
      return false;
    })()`);
  const key = (init: { key: string; ctrlKey?: boolean }) => js(`document.dispatchEvent(new KeyboardEvent('keydown', ${JSON.stringify({ bubbles: true, ...init })}))`);
  const hits = `[...document.querySelectorAll('[data-testid="search-hit"]')].map((el) => el.textContent)`;

  seed(project.dir);
  await click('[data-testid="go-home"]');
  await key({ key: 'k', ctrlKey: true });
  await set('[data-testid="palette"] input[aria-label="Buscar"]', 'desconto', 'input');
  checks['acha'] = await until(`${hits}.length === 2`);
  await shot('busca-palavra');

  await set('[data-testid="search-speaker"]', 'Helena', 'change');
  await set('[data-testid="search-from"]', '2026-03-01', 'change');
  await set('[data-testid="search-to"]', '2026-03-31', 'change');
  checks['filtra'] = await until(`${hits}.length === 1 && ${hits}[0].includes('março')`);
  report['fala'] = await js<string[]>(hits);
  await shot('busca-filtros');

  await key({ key: 'Enter' });
  checks['abriu'] = await until(`document.querySelector('[data-testid="transcript"]')?.dataset.cited === '2'`);
  checks['falaCerta'] = await until(`document.querySelector('[data-testid="transcript-line"].citada')?.textContent.includes(${JSON.stringify(SPOKEN)})`);
  checks['tocaDaFala'] = await until(`(() => {
    const el = document.querySelector('[data-testid="transcript"]');
    const time = Number(el?.dataset.time);
    return el?.dataset.state === 'tocando' && time >= ${TARGET} && time < ${TARGET + 4};
  })()`);
  report['tempo'] = await js<string>(`document.querySelector('[data-testid="transcript"]')?.dataset.time`);
  checks['paletaFechou'] = await js<boolean>(`!document.querySelector('[data-testid="palette"]')`);
  await shot('busca-aberta');

  // O arquivo muda com a reunião aberta, e ganha outra voz no mesmo instante: a busca relê e marca a certa.
  rewrite(project.dir);
  // Uma correção aberta não se perde: a releitura espera a pessoa salvar ou cancelar.
  await click('[data-testid="line-edit"]');
  await set('[data-testid="line-text"]', 'Texto ainda não salvo', 'input');
  await key({ key: 'k', ctrlKey: true });
  await set('[data-testid="palette"] input[aria-label="Buscar"]', 'reajuste', 'input');
  checks['achaNova'] = await until(`${hits}.length === 1`);
  await key({ key: 'Enter' });
  checks['avisaCorrecao'] = await until(`document.body.textContent.includes('Salve ou cancele o que está editando')`);
  checks['guardaCorrecao'] = await js<boolean>(`document.querySelector('[data-testid="line-text"]')?.value === 'Texto ainda não salvo'`);
  await js(`document.querySelector('[data-testid="line-text"]')?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`);
  checks['releu'] = await until(`document.querySelector('[data-testid="transcript-line"].citada')?.textContent.includes('reajuste')`);

  // O mesmo vale para um nome digitado e não salvo.
  await click('.falante-btn');
  await set('input[data-speaker="sistema:0"]', 'Heloísa', 'input');
  rewrite(project.dir, 'E a multa fica para agosto.');
  await key({ key: 'k', ctrlKey: true });
  await set('[data-testid="palette"] input[aria-label="Buscar"]', 'multa', 'input');
  await until(`${hits}.length === 1`);
  await key({ key: 'Enter' });
  await until(`document.body.textContent.includes('Salve ou cancele o que está editando')`);
  checks['guardaNome'] = await js<boolean>(`document.querySelector('input[data-speaker="sistema:0"]')?.value === 'Heloísa'`);
}

function rewrite(dir: string, last = 'E o reajuste fica para junho.'): void {
  const files = meeting(MARCH, [
    line(0, 'Bom dia, pessoal. Vamos começar pelo preço.'),
    line(TARGET * 1000, SPOKEN),
    { ...line(TARGET * 1000, last), falante: 'sistema:1' },
  ]);
  for (const [path, text] of Object.entries(files)) writeFileSync(join(dir, path), text);
}

function seed(dir: string): void {
  const files = {
    ...meeting(MARCH, [
      line(0, 'Bom dia, pessoal. Vamos começar pelo preço.'),
      line(20_000, 'O cliente pediu um prazo maior.'),
      line(TARGET * 1000, SPOKEN),
      line(60_000, 'Combinado, eu mando a proposta.'),
    ]),
    ...meeting('2026-04-14-1000', [line(0, 'Em abril não tem desconto.')]),
  };
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
  for (const track of ['mic', 'sistema']) writeFileSync(join(dir, 'reunioes', MARCH, `${track}.wav`), silence(SECONDS));
}
