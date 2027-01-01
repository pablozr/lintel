import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { app, nativeTheme, type BrowserWindow } from 'electron';
import { FakeAgent } from '../modules/workflow';
import type { Services } from './container';
import { smokeUi } from './smoke-ui';

type Js = <T>(code: string) => Promise<T>;

/** Só aparece na resposta do provedor falso: achá-lo no disco é vazamento. */
const SECRET = 'o lançamento do Portal fica para maio';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const answer = (text: string): ReturnType<FakeAgent['answer']> => [{ type: 'texto', text }, { type: 'fim' }];

/** "O que perdi?" (ADR-0053): consentimento, espera, cancelar, resumo, novidade, falha e parar no meio de um pedido. */
export async function catchUpThroughUi(
  win: BrowserWindow,
  js: Js,
  waitFor: string,
  record: () => Promise<unknown>,
  projectDir: string,
  services: Services,
  /** Termina a frase do transcritor falso: a palavra seguinte abre outra fala. */
  endPhrase: () => void,
  report: Record<string, unknown>,
  checks: Record<string, boolean>,
): Promise<void> {
  const { shots, click, has, text } = smokeUi(win, js, waitFor);
  const until = async (name: string, check: () => boolean | Promise<boolean>) => {
    for (let i = 0; i < 400; i++) {
      if (await check()) return;
      await sleep(100);
    }
    throw new Error(`o-que-perdi: ${name} não aconteceu`);
  };
  const shot = async (name: string) => {
    if (!shots) return;
    const theme = nativeTheme.themeSource;
    for (const [source, suffix] of [['light', 'claro'], ['dark', 'escuro']] as const) {
      nativeTheme.themeSource = source;
      await js(`document.querySelector('[data-testid="catch-up"]').scrollIntoView({ block: 'center' })`);
      await sleep(600);
      writeFileSync(join(shots, `o-que-perdi-${name}-${suffix}.png`), (await win.webContents.capturePage()).toPNG());
    }
    nativeTheme.themeSource = theme;
  };
  const ready = '[data-testid="catch-up-ask"][aria-disabled="false"]';
  /** Como no teclado: o botão tem o foco quando é acionado. */
  const press = (selector: string) =>
    js(`(${waitFor})(${JSON.stringify(selector)}).then((el) => { el.focus(); el.click(); return true; })`);
  const focus: Record<string, string> = {};
  report['foco'] = focus;
  const noteFocus = async (when: string) => {
    await sleep(200);
    focus[when] = await js<string>(`document.activeElement?.dataset.testid ?? document.activeElement?.tagName`);
  };
  /** Teclas de verdade: só o Chromium mostra o que a repetição aciona. Ela começa depois de 700 ms, acima do padrão do Windows. */
  const key = (type: 'keyDown' | 'keyUp', keyCode: 'Return' | 'Space', repeat = false) => {
    const modifiers: 'isautorepeat'[] = repeat ? ['isautorepeat'] : [];
    win.webContents.sendInputEvent({ type, keyCode, modifiers });
    if (type === 'keyDown') win.webContents.sendInputEvent({ type: 'char', keyCode: keyCode === 'Return' ? '\r' : ' ', modifiers });
  };
  const focusOn = (selector: string) => js(`(${waitFor})(${JSON.stringify(selector)}).then((el) => { el.focus(); return true; })`);
  const repeatKey = async (keyCode: 'Return' | 'Space') => {
    await sleep(700);
    for (let i = 0; i < 5; i++) {
      key('keyDown', keyCode, true);
      await sleep(40);
    }
  };
  const hold = async (selector: string, keyCode: 'Return' | 'Space') => {
    await focusOn(selector);
    key('keyDown', keyCode);
    await repeatKey(keyCode);
    key('keyUp', keyCode);
    await sleep(400);
  };
  const gone = (selector: string) => js<boolean>(`!document.querySelector(${JSON.stringify(selector)})`);
  const lastTime = (prompt: string) => prompt.match(/^\[([\d:]+)\]/gm)?.at(-1) ?? '';

  const fake = new FakeAgent('claude', () => []);
  services.workflow.agents.claude = fake;
  services.settings.update({ whisper: { model: 'small', live: true, rtf: { small: 0.1 }, measuredAt: '' } });
  await record();

  checks['nadaSemClique'] = fake.asks.length === 0;
  await press(ready);
  // A primeira consulta abre os CLIs desta máquina, que podem demorar.
  await until('o aviso de dados', () => js<boolean>(`!!document.querySelector('[data-testid="consent-dialog"][open]')`));
  checks['pedeConsentimento'] = fake.asks.length === 0;
  fake.answer = () => [{ type: 'esperar-cancelar' }];
  await press('[data-testid="consent-accept"]');
  await until('o primeiro pedido', () => fake.asks.length === 1);
  await sleep(1200);
  report['espera'] = await text('[data-testid="catch-up-hint"]');
  checks['mostraEspera'] = /Claude está resumindo… [1-9]\d* s/.test(String(report['espera']));
  checks['semSegundoClique'] = await js<boolean>(`!document.querySelector('[data-testid="catch-up-ask"]')`);
  await noteFocus('durante');
  await shot('espera');
  await press('[data-testid="catch-up-cancel"]');
  await noteFocus('cancelado');
  await until('cancelar no provedor', () => fake.asks[0]!.signal.aborted);

  fake.answer = ({ prompt }) =>
    answer(`A conversa é sobre o prazo: ${SECRET}.\n- ${lastTime(prompt)} A data mudou por causa da homologação.\n- [59:59] A Ana envia o contrato até sexta.`);
  await press(ready);
  const first = await text('[data-testid="catch-up-result"]');
  report['resumo'] = first;
  await noteFocus('pronto');
  checks['resumo'] = first.includes(SECRET) && /\d\d:\d\d\s+A data mudou/.test(first);
  checks['dizAteOnde'] = /Até\s+\d\d:(?!00)\d\d/.test(first);
  checks['tempoInventadoNaoPassa'] = !first.includes('59:59') && first.includes('(sem tempo conferido)');
  await shot('resumo');

  endPhrase();
  await sleep(2500);
  // Espaço apertado em "Fechar" e solto depois que o foco já foi para "O que perdi?".
  await has(ready);
  const asked = fake.asks.length;
  await focusOn('[data-testid="catch-up-close"]');
  key('keyDown', 'Space');
  key('keyDown', 'Return');
  key('keyUp', 'Return');
  await repeatKey('Space');
  await noteFocus('espacoCruzado');
  key('keyUp', 'Space');
  await sleep(400);
  checks['espacoSoltoEmOutroNaoEnvia'] = (await gone('[data-testid="catch-up-result"]')) && fake.asks.length === asked;

  fake.answer = ({ prompt }) => answer(`Agora falam da equipe.\n- [00:00] O prazo ficou para maio.\n- ${lastTime(prompt)} O João entra no projeto.`);
  await click(ready);
  checks['destacaNovidade'] = await has('[data-testid="catch-up-fresh"]');
  await shot('novidade');

  endPhrase();
  await sleep(2500);
  fake.answer = () => [{ type: 'esperar-cancelar' }];
  const held = fake.asks.length;
  await hold(ready, 'Return');
  await until('o pedido com Enter', () => fake.asks.length === held + 1);
  checks['enterSeguradoNaoCancela'] = !fake.asks.at(-1)!.signal.aborted;
  await focusOn('[data-testid="catch-up-cancel"]');
  key('keyDown', 'Return');
  key('keyUp', 'Return');
  await until('cancelar com Enter', () => fake.asks.at(-1)!.signal.aborted);
  await has(ready);
  await hold('[data-testid="catch-up-close"]', 'Return');
  checks['enterSeguradoNaoEnvia'] = (await gone('[data-testid="catch-up-result"]')) && fake.asks.length === held + 1;
  await noteFocus('fechado');

  fake.answer = () => [{ type: 'erro', message: 'O limite do plano foi atingido. Tente de novo às 18h.' }];
  await click(ready);
  report['falha'] = await text('[data-testid="catch-up-error"]');
  checks['falhaDizMotivo'] = String(report['falha']).includes('limite do plano');
  await shot('falha');

  fake.answer = () => [{ type: 'esperar-cancelar' }];
  const before = fake.asks.length;
  await hold('[data-testid="catch-up-retry"]', 'Space');
  await until('o último pedido', () => fake.asks.length === before + 1);
  checks['espacoSeguradoPedeUmaVez'] = !fake.asks.at(-1)!.signal.aborted;
  await noteFocus('deNovo');
  checks['focoFica'] =
    JSON.stringify(focus) ===
    JSON.stringify({ durante: 'catch-up-cancel', cancelado: 'catch-up-ask', pronto: 'catch-up-ask', espacoCruzado: 'catch-up-ask', fechado: 'catch-up-ask', deNovo: 'catch-up-cancel' });
  const [mm, ss] = (await text('[data-testid="rec-timer"]')).split(':').map(Number);
  const shown = mm! * 60 + ss!;
  const stopping = Date.now();
  await click('[data-testid="rec-stop"]');
  await until('cancelar ao parar', () => fake.asks.at(-1)!.signal.aborted);
  const folder = join(projectDir, 'reunioes');
  const meeting = () => readdirSync(folder, { withFileTypes: true }).find((d) => d.isDirectory());
  await until('salvar a reunião', () => !!meeting() && existsSync(join(folder, meeting()!.name, 'notas.md')));
  const dir = join(folder, meeting()!.name);
  const duration = Number(/^durationSec: ([\d.]+)\s*$/m.exec(readFileSync(join(dir, 'meta.yaml'), 'utf8'))?.[1]);
  const audio = (statSync(join(dir, 'mic.wav')).size - 44) / 2 / 16_000;
  report['audio'] = { mostrado: shown, duracao: duration, noArquivo: audio, paradaMs: Date.now() - stopping };
  checks['audioInteiro'] = duration >= shown && Math.abs(audio - duration) < 0.2;
  checks['someAoParar'] = await js<boolean>(`!document.querySelector('[data-testid="catch-up-result"]')`);
  await until('transcrever', () => existsSync(join(dir, 'transcricao.json')));

  const leaks = filesWith(dirname(app.getPath('userData')), SECRET);
  report['vazou'] = leaks;
  checks['nadaNoDisco'] = leaks.length === 0;
}

/** Os arquivos da pasta do smoke (dados do app, banco e projeto) que contêm o texto. */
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
