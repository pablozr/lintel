import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { BrowserWindow } from 'electron';
import { GitRepo } from '../platform/git';

const MEETING = '2026-01-05-1000';
const LINES = [
  { speaker: 'sistema:0', text: 'Bom dia, pessoal. Hoje a gente fecha o escopo do portal.' },
  { speaker: 'sistema:0', text: 'A nota fiscal vem do çape, e o boleto vem do banco.' },
  { speaker: 'sistema:0', text: 'Eu preciso disso pronto até março.' },
  { speaker: 'sistema:1', text: 'Combinado, a gente começa pela nota fiscal.' },
];
const WRONG = LINES[1]!.text;
const RIGHT = 'A nota fiscal vem do SAP, e o boleto vem do banco.';

/** Conserta uma palavra e troca o falante pela tela, vê a ata aprovada ficar desatualizada e volta ao original (ADR-0034). */
export async function correctionThroughUi(
  win: BrowserWindow,
  js: <T>(code: string) => Promise<T>,
  waitForInRenderer: string,
  project: { id: string; dir: string },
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
  const set = (selector: string, value: string, event: string) =>
    js(`(${waitForInRenderer})('${selector}').then((el) => { el.value = ${JSON.stringify(value)}; el.dispatchEvent(new Event('${event}')); })`);
  const until = (condition: string) =>
    js<boolean>(`(async () => {
      for (let i = 0; i < 100; i++) { if (${condition}) return true; await new Promise((r) => setTimeout(r, 100)); }
      return false;
    })()`);
  const step = (n: number) => js(`document.querySelectorAll('.trilho .passo')[${n}].click()`);
  const edit = (line: number) => js(`document.querySelectorAll('[data-testid="line-edit"]')[${line}].click()`);
  const file = (name: string) => readFileSync(join(project.dir, 'reunioes', MEETING, name), 'utf8');

  seed(project.dir);
  const git = new GitRepo(project.dir);
  await git.commitAll('reunioes: exemplo');
  writeFileSync(join(project.dir, 'ata', 'ata.md'), `# Ata\n\nA nota fiscal vem do çape [00:06].\n`);
  await git.commitAll('ata: exemplo');
  await js(`window.api.projects.approve(${JSON.stringify(project.id)}, 'ata', 'Marina')`);
  await step(2);
  await js(`(${waitForInRenderer})('.trilho .passo:nth-of-type(3)[aria-current]', 10000)`);
  await step(0);

  await click('[data-testid="open-transcript"]');
  await js(`(${waitForInRenderer})('[data-testid="transcript-line"]')`);
  await shot('corrigir-antes');
  // O lápis só aparece com o ponteiro na fala.
  const at = await js<{ x: number; y: number }>(`(() => { const r = document.querySelectorAll('[data-testid="transcript-line"]')[1].getClientRects()[0]; return { x: Math.round(r.x + 40), y: Math.round(r.y + 8) }; })()`);
  win.webContents.sendInputEvent({ type: 'mouseMove', ...at });
  checks['lapisNoPonteiro'] = await until(`getComputedStyle(document.querySelectorAll('[data-testid="line-edit"]')[1]).opacity === '1'`);
  await shot('corrigir-lapis');

  await edit(1);
  await set('[data-testid="line-text"]', RIGHT, 'input');
  await shot('corrigir-editor');
  await click('[data-testid="line-save"]');
  checks['textoNaTela'] = await until(`document.querySelectorAll('[data-testid="transcript-line"]')[1].textContent.includes('SAP')`);
  await until(`!document.querySelector('[data-testid="line-editor"]')`);
  await edit(2);
  await set('[data-testid="line-speaker"]', 'sistema:1', 'change');
  await click('[data-testid="line-save"]');
  checks['falanteNaTela'] = await until(`document.querySelectorAll('.turno').length === 2 && document.querySelectorAll('.turno')[1].textContent.includes('março')`);
  await shot('corrigir-depois');

  const saved = file('transcricao.json');
  checks['transcricaoCorrigida'] = saved.includes(RIGHT) && !saved.includes(WRONG) && file('transcricao.md').includes(RIGHT);
  checks['originalGuardado'] = file('correcoes.json').includes(WRONG);
  checks['tempoIgual'] = (JSON.parse(saved) as { segmentos: { inicioMs: number }[] }).segmentos.map((s) => s.inicioMs).join() === '0,6000,12000,18000';
  const log = await git.log();
  report['commit'] = log[0]?.message;
  checks['commit'] = log[0]?.message === `reunioes: corrige a transcrição de ${MEETING}`;

  await step(1);
  checks['ataDesatualizada'] = await until(`document.querySelector('[data-testid="approval"]')?.textContent.includes('Uma etapa anterior mudou')`);
  await shot('corrigir-ata');
  // Consultar outra etapa e clicar na atual volta ao documento dela.
  await js(`document.querySelector('.consulta button').click()`);
  const consulting = await until(`!!document.querySelector('.consulta .volta')`);
  await step(1);
  checks['voltaAoDocumento'] = consulting && (await until(`!document.querySelector('.consulta .volta')`));

  await step(0);
  // A reunião continua aberta na etapa.
  await js(`(${waitForInRenderer})('[data-testid="transcript-line"]')`);
  await edit(1);
  await click('[data-testid="line-restore"]');
  checks['voltouAoOriginal'] = await until(`document.querySelectorAll('[data-testid="transcript-line"]')[1].textContent.includes('çape')`);
  checks['soFicouUmaCorrecao'] = (JSON.parse(file('correcoes.json')) as { correcoes: unknown[] }).correcoes.length === 1;
}

function seed(dir: string): void {
  const folder = join(dir, 'reunioes', MEETING);
  mkdirSync(folder, { recursive: true });
  mkdirSync(join(dir, 'ata'), { recursive: true });
  writeFileSync(
    join(folder, 'meta.yaml'),
    `id: ${MEETING}\nmode: online\nheadphones: true\nmicLabel: Microfone\nstartedAt: 2026-01-05T10:00:00\nendedAt: 2026-01-05T10:00:24\ndurationSec: 24\ninterrupted: false\n`,
  );
  const segmentos = LINES.map(({ speaker, text }, i) => {
    const words = text.split(' ');
    const at = (n: number) => i * 6_000 + Math.round((n * 5_000) / words.length);
    return {
      inicioMs: at(0),
      fimMs: at(words.length),
      falante: speaker,
      trilha: 'sistema',
      texto: text,
      palavras: words.map((texto, n) => ({ inicioMs: at(n), fimMs: at(n + 1), texto })),
    };
  });
  const falantes = { 'sistema:0': 'Ana', 'sistema:1': 'Bruno' };
  writeFileSync(join(folder, 'transcricao.json'), JSON.stringify({ versao: 2, modelo: 'smoke', falantes, segmentos }));
}
