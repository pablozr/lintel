import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { app, dialog, type BrowserWindow } from 'electron';
import { GitRepo } from '../platform/git';
import { crashOnPurpose } from './smoke-console';
import { seedMeeting } from './smoke-correction';
import { smokeUi } from './smoke-ui';

const MEETING = '2026-01-05-1000';
const LINES = [
  { speaker: 'sistema:0', text: 'Bom dia, pessoal. Hoje a gente fecha o escopo do portal.' },
  { speaker: 'sistema:0', text: 'A nota fiscal vem do çape, e o boleto vem do banco.' },
  { speaker: 'sistema:1', text: 'Combinado, a gente começa pela nota fiscal.' },
];
const TYPED = 'A nota fiscal vem do SAP, e o boleto vem do banco.';
const LATER = 'A nota fiscal vem do SAP, e o boleto vem do gerente.';

/** Os arquivos destas pastas que têm o texto. Os que o Chromium segura abertos não dão para ler. */
function filesWith(text: string, ...dirs: string[]): string[] {
  const found: string[] = [];
  for (const dir of dirs)
    for (const entry of readdirSync(dir, { recursive: true, withFileTypes: true })) {
      if (!entry.isFile()) continue;
      const file = join(entry.parentPath, entry.name);
      try {
        const bytes = readFileSync(file);
        if (bytes.includes(text) || bytes.includes(Buffer.from(text, 'utf16le'))) found.push(file);
      } catch {
        // Preso pelo próprio Chromium.
      }
    }
  return found;
}

type Js = <T>(code: string) => Promise<T>;

function draftUi(win: BrowserWindow, js: Js, waitFor: string, dir: string) {
  const ui = smokeUi(win, js, waitFor);
  const until = (condition: string) =>
    js<boolean>(`(async () => {
      for (let i = 0; i < 100; i++) { if (${condition}) return true; await new Promise((r) => setTimeout(r, 100)); }
      return false;
    })()`);
  const type = (value: string) =>
    js(`(${waitFor})('[data-testid="line-text"]').then((el) => { el.value = ${JSON.stringify(value)}; el.dispatchEvent(new Event('input')); })`);
  const edit = (line: number) => js(`document.querySelectorAll('[data-testid="line-edit"]')[${line}].click()`);
  /** O texto no editor, e em qual fala ele está. */
  const editorHas = (value: string, line: number) =>
    until(`document.querySelector('[data-testid="line-text"]')?.value === ${JSON.stringify(value)} &&
      document.querySelector('[data-testid="line-editor"]').nextElementSibling.querySelector('[data-index="${line}"]') !== null`);
  const transcript = join(dir, 'reunioes', MEETING, 'transcricao.json');
  const saved = () => {
    try {
      return readdirSync(join(app.getPath('userData'), 'rascunhos'));
    } catch {
      return [];
    }
  };
  const noneSaved = async () => {
    for (let i = 0; i < 50 && saved().length; i++) await new Promise((r) => setTimeout(r, 100));
    return saved().length === 0;
  };
  return { ...ui, until, type, edit, editorHas, transcript, saved, noneSaved };
}

/** Digita numa fala e avisa o fim da sessão, como o Windows ao desligar. O smoke.mjs mata o app logo depois. */
export async function draftBeforeKill(win: BrowserWindow, js: Js, waitFor: string, project: { dir: string }, checks: Record<string, boolean>): Promise<void> {
  const ui = draftUi(win, js, waitFor, project.dir);
  seedMeeting(project.dir, MEETING, LINES);
  await new GitRepo(project.dir).commitAll('reunioes: exemplo');
  // Ir e voltar de etapa faz a lista ver a reunião que apareceu na pasta.
  await js(`document.querySelectorAll('.trilho .passo')[2].click()`);
  await js(`(${waitFor})('.trilho .passo:nth-of-type(3)[aria-current]', 10000)`);
  await js(`document.querySelectorAll('.trilho .passo')[0].click()`);
  await ui.click('[data-testid="open-transcript"]');
  await js(`(${waitFor})('[data-testid="transcript-line"]')`);
  await ui.edit(1);
  await ui.type(TYPED);
  // O `close` não vem no desligamento, e estes dois não perguntam nada à pessoa.
  win.emit('query-session-end', { preventDefault: () => undefined, reasons: ['shutdown'] });
  win.emit('session-end', { reasons: ['shutdown'] });
  checks['editando'] = await ui.editorHas(TYPED, 1);
  await new Promise((r) => setTimeout(r, 2000));
}

/** Deixa uma fala em edição e a resposta "Descartar e fechar" pronta. Quem fecha a janela é o smoke.ts, depois do relatório. */
export async function draftBeforeClose(win: BrowserWindow, js: Js, waitFor: string, project: { dir: string }, checks: Record<string, boolean>): Promise<void> {
  const ui = draftUi(win, js, waitFor, project.dir);
  await js(`(${waitFor})('app-sidebar .projeto').then((el) => el.click())`);
  await ui.click('[data-testid="open-transcript"]');
  await js(`(${waitFor})('[data-testid="transcript-line"]')`);
  await ui.edit(0);
  await ui.type('Texto descartado ao fechar.');
  await new Promise((r) => setTimeout(r, 1500));
  checks['guardadoAntesDeFechar'] = ui.saved().length === 1;
  dialog.showMessageBox = (async () => ({ response: 1, checkboxChecked: false })) as typeof dialog.showMessageBox;
}

export async function draftAfterKill(win: BrowserWindow, js: Js, waitFor: string, project: { dir: string }, report: Record<string, unknown>, checks: Record<string, boolean>): Promise<void> {
  const ui = draftUi(win, js, waitFor, project.dir);
  const before = readFileSync(ui.transcript, 'utf8');
  const reload = async () => {
    const loaded = new Promise<void>((r) => win.webContents.once('did-finish-load', () => r()));
    win.webContents.reload();
    await loaded;
  };
  const openFromNotice = async () => {
    const shown = await ui.has('[data-testid="draft-open"]');
    if (shown) await ui.click('[data-testid="draft-open"]');
    return shown;
  };

  checks['avisaAoAbrir'] = await ui.has('[data-testid="draft-open"]');
  if (!checks['avisaAoAbrir']) {
    // Sem o aviso, ainda vale saber se o texto está na fala.
    await js(`(${waitFor})('app-sidebar .projeto').then((el) => el.click())`);
    await ui.click('[data-testid="open-transcript"]');
    checks['voltouNaFala'] = await js<boolean>(`new Promise((r) => setTimeout(r, 3000)).then(() => !!document.querySelector('[data-testid="line-text"]'))`);
    return;
  }
  await ui.shot('rascunho-aviso');
  await openFromNotice();
  checks['voltouNaFala'] = await ui.editorHas(TYPED, 1);
  checks['marcadoNaoSalvo'] = await ui.has('[data-testid="draft-restored"]');
  await ui.shot('rascunho-voltou', '[data-testid="line-editor"]');
  checks['nadaSalvoSozinho'] = readFileSync(ui.transcript, 'utf8') === before && (await new GitRepo(project.dir).log()).length === 2;

  // Banco, log, git e pasta do projeto sem o texto: só o arquivo do rascunho.
  const holders = filesWith(TYPED, app.getPath('userData'), project.dir);
  checks['textoSoNoRascunho'] = holders.length === 1 && holders[0]!.startsWith(join(app.getPath('userData'), 'rascunhos'));

  // A tela cai com o processo principal vivo.
  await ui.type(LATER);
  await new Promise((r) => setTimeout(r, 2000));
  const gone = new Promise<void>((r) => win.webContents.once('render-process-gone', () => r()));
  crashOnPurpose(win.webContents);
  await gone;
  await reload();
  checks['voltouDaQuedaDaTela'] = (await openFromNotice()) && (await ui.editorHas(LATER, 1));

  // Com o app fechado, a transcrição muda por fora: o texto não entra em fala nenhuma.
  const changed = JSON.parse(before) as { segmentos: { texto: string }[] };
  changed.segmentos[1]!.texto = 'A nota fiscal vem de outro lugar.';
  writeFileSync(ui.transcript, JSON.stringify(changed));
  await reload();
  checks['falaMudouMostraSeparado'] = (await openFromNotice()) && (await ui.has('[data-testid="draft-orphan"]')) &&
    (await ui.text('[data-testid="draft-orphan"]')).includes(LATER) && !(await js<boolean>(`!!document.querySelector('[data-testid="line-text"]')`));
  await ui.shot('rascunho-fala-mudou');
  await ui.click('[data-testid="draft-discard"]');
  checks['descartarApaga'] = (await ui.until(`!document.querySelector('[data-testid="draft-orphan"]')`)) && (await ui.noneSaved());

  // Cancelar e salvar também apagam, e nada volta ao reabrir.
  await ui.edit(0);
  await ui.type('Texto cancelado.');
  const kept = ui.saved().length;
  await js(`document.querySelector('[data-testid="line-text"]').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`);
  checks['cancelarApaga'] = await ui.noneSaved();
  await ui.edit(0);
  await ui.type('Bom dia. Hoje a gente fecha o escopo do portal.');
  await ui.click('[data-testid="line-save"]');
  checks['salvarApaga'] = (await ui.until(`!document.querySelector('[data-testid="line-editor"]')`)) && (await ui.noneSaved());
  report['rascunhosAntesDeCancelar'] = kept;
  await reload();
  await js(`(${waitFor})('app-sidebar .projeto')`);
  await new Promise((r) => setTimeout(r, 1000));
  checks['naoFicaNoDisco'] = filesWith(LATER, app.getPath('userData'), project.dir).length === 0;
  checks['naoRessuscita'] = !(await js<boolean>(`!!document.querySelector('[data-testid="draft-open"]')`));
}
