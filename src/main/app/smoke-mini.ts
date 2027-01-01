import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { BrowserWindow, nativeTheme } from 'electron';
import { crashOnPurpose } from './smoke-console';

type Js = <T>(code: string) => Promise<T>;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Mini janela de gravação: abre pela tela, anota, fecha, reabre e para com a principal minimizada. */
export async function miniThroughUi(
  win: BrowserWindow,
  js: Js,
  waitFor: string,
  record: () => Promise<unknown>,
  projectDir: string,
  report: Record<string, unknown>,
  checks: Record<string, boolean>,
): Promise<void> {
  const shots = process.env['LINTEL_SMOKE_SCREENSHOT'];
  const until = async (name: string, check: () => boolean | Promise<boolean>) => {
    for (let i = 0; i < 200; i++) {
      if (await check()) return;
      await sleep(100);
    }
    throw new Error(`mini: ${name} não aconteceu`);
  };
  const minis = () => BrowserWindow.getAllWindows().filter((w) => w !== win && !w.isDestroyed() && w.isAlwaysOnTop());
  const inMini = <T>(code: string) => minis()[0]!.webContents.executeJavaScript(code, true) as Promise<T>;
  const click = (run: Js, testid: string) =>
    run(`(${waitFor})('[data-testid="${testid}"]:not(:disabled)').then((el) => { el.click(); return true; })`);
  const seconds = async () => {
    const [mm, ss] = (await inMini<string>(`document.querySelector('[data-testid="mini-timer"]').textContent.trim()`)).split(':');
    return Number(mm) * 60 + Number(ss);
  };
  const openMini = async () => {
    await click(js, 'rec-mini');
    await until('abrir', () => minis().length === 1 && minis()[0]!.isVisible());
    // O clique por código não passa pela janela real; o do usuário também não a afeta.
    minis()[0]!.setIgnoreMouseEvents(true);
    await inMini(`(${waitFor})('[data-testid="mini-timer"]').then(() => true)`);
    await until('estado na mini', async () => (await seconds()) > 0);
  };

  await record();
  await openMini();
  const mini = minis()[0]!;
  const [width, height] = mini.getContentSize();
  report['janela'] = { width, height, bounds: mini.getBounds() };
  checks['sempreNoTopo'] = mini.isAlwaysOnTop();
  checks['naoRoubaFoco'] = !mini.isFocused();
  checks['travada'] = !mini.isResizable() && !mini.isMinimizable();

  const before = await seconds();
  let level = 0;
  for (let i = 0; i < 25; i++) {
    level = Math.max(level, await inMini<number>(`parseFloat(document.querySelector('[data-testid="mini-mic"] span').style.transform.slice(7)) * 100 || 0`));
    await sleep(100);
  }
  checks['tempoAvanca'] = (await seconds()) >= before + 2;
  checks['niveis'] = level > 0;

  await inMini(`(() => {
    const field = document.querySelector('[data-testid="mini-note"]');
    field.value = 'nota pela mini';
    field.dispatchEvent(new Event('input'));
    field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  })()`);
  const status = () => inMini<string>(`document.querySelector('[data-testid="mini-status"]').textContent.trim()`);
  await until('confirmar a nota', async () => (await status()).startsWith('Nota gravada em'));
  report['retorno'] = await status();
  checks['campoLimpo'] = (await inMini<string>(`document.querySelector('[data-testid="mini-note"]').value`)) === '';
  checks['semRolagem'] = await inMini<boolean>(`document.documentElement.scrollHeight <= innerHeight && document.documentElement.scrollWidth <= innerWidth`);

  if (shots) {
    const theme = nativeTheme.themeSource;
    for (const [source, name] of [['light', 'claro'], ['dark', 'escuro']] as const) {
      nativeTheme.themeSource = source;
      await sleep(600);
      writeFileSync(join(shots, `mini-${name}.png`), (await mini.webContents.capturePage()).toPNG());
    }
    nativeTheme.themeSource = theme;
    writeFileSync(join(shots, 'mini-principal.png'), (await win.webContents.capturePage()).toPNG());
  }

  await click(inMini, 'mini-close');
  await until('fechar', () => minis().length === 0);
  const timer = () => js<string>(`document.querySelector('[data-testid="rec-timer"]').textContent.trim()`);
  const closedAt = await timer();
  await sleep(2000);
  checks['fecharNaoPara'] = (await timer()) !== closedAt;

  // Alt+F4 chega como `close`; dá para abrir de novo.
  await openMini();
  minis()[0]!.close();
  await until('fechar com Alt+F4', () => minis().length === 0);
  await openMini();

  // A tela da mini cai: a janela some, a gravação segue e o botão cria outra.
  crashOnPurpose(minis()[0]!.webContents);
  await until('fechar a mini caída', () => minis().length === 0);
  await openMini();

  // Em outra etapa o painel de reuniões nem está montado, e a principal ainda fica minimizada.
  await js(`document.querySelectorAll('.trilho .passo')[1].click()`);
  await until('sair da Reunião', () => js<boolean>(`!document.querySelector('app-meetings-panel')`));
  win.minimize();
  await until('minimizar', () => win.isMinimized());
  const hiddenAt = await seconds();
  await sleep(2500);
  const stoppedAt = await seconds();
  checks['minimizadaSegue'] = stoppedAt >= hiddenAt + 2;

  await click(inMini, 'mini-stop');
  await until('fechar ao parar', () => minis().length === 0);
  const folder = join(projectDir, 'reunioes');
  const meetings = () => readdirSync(folder, { withFileTypes: true }).filter((d) => d.isDirectory());
  await until('salvar a reunião', () => meetings().length === 1 && existsSync(join(folder, meetings()[0]!.name, 'notas.md')));
  const dir = join(folder, meetings()[0]!.name);
  const notes = readFileSync(join(dir, 'notas.md'), 'utf8');
  const duration = Number(/^durationSec: ([\d.]+)\s*$/m.exec(readFileSync(join(dir, 'meta.yaml'), 'utf8'))?.[1]);
  report['notas'] = notes;
  report['duracao'] = { gravada: duration, naMiniAoParar: stoppedAt };
  checks['notaSalva'] = notes.includes('nota pela mini') && notes.includes('nota do smoke');
  checks['duracao'] = duration >= stoppedAt && duration <= stoppedAt + 3;
  // A passada final entra na fila como no Parar da tela principal.
  await until('transcrever', () => existsSync(join(dir, 'transcricao.json')));
  checks['transcreveu'] = true;

  win.restore();
  await js(`document.querySelectorAll('.trilho .passo')[0].click()`);
  checks['naLista'] = await js<boolean>(`(${waitFor})('[data-testid="meeting-item"]', 20000).then(() => true)`);
}
