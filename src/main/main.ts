import { app, nativeTheme } from 'electron';
import { join } from 'node:path';
import { benchOptions, benchUso } from './app/bench-uso';
import { confirmCloseWithEdit, confirmCloseWithJobs } from './app/close-window';
import { createServices, registerIpc, startServices } from './app/container';
import { serveMeetingAudio } from './app/meeting-audio-protocol';
import { setupMiniWindow } from './app/mini-window';
import { registerSchemes, serveRenderer } from './app/renderer-protocol';
import { runSmokeCheck, smokeOptions } from './app/smoke';
import { startAutoUpdate } from './app/updater';
import { cancelRecordingImport, dropOpenDrafts } from './modules/meetings';
import { applyTheme, createMainWindow, showMainWindow } from './app/window';

const devServerUrl = app.isPackaged ? undefined : process.env['LINTEL_DEV_URL'];
const smoke = process.env['LINTEL_SMOKE'] === '1';
// O `npm run bench:uso` mede o app como ele é: sem tirar o freio do Chromium em segundo plano.
const bench = smoke && process.env['LINTEL_SMOKE_STEP'] === 'bench-uso';

// Pasta de dados separada, para o smoke e o dev não mexerem nos projetos de verdade.
const userData = process.env['LINTEL_USER_DATA'];
if (userData) app.setPath('userData', userData);

registerSchemes();

if (smoke) {
  // Microfone falso (um bipe) e permissão sem diálogo, para o smoke gravar sem hardware. No passo
  // importar-audio não: a permissão sem diálogo passa por cima da recusa que ele confere na janela que decodifica.
  if (process.env['LINTEL_SMOKE_STEP'] !== 'importar-audio') app.commandLine.appendSwitch('use-fake-ui-for-media-stream');
  // O passo deriva mede a gravação como ela é: microfone de verdade e janela em segundo plano sem proteção.
  if (process.env['LINTEL_SMOKE_STEP'] !== 'deriva') {
    app.commandLine.appendSwitch('use-fake-device-for-media-stream');
    // Com a janela atrás de outra, o Chromium para de pintar e a captura repete o quadro antigo.
    app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
    // A janela coberta por outra não pinta, e a medida esperaria o quadro que não vem.
    if (bench) app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion');
    else {
      app.commandLine.appendSwitch('disable-renderer-backgrounding');
      app.commandLine.appendSwitch('disable-background-timer-throttling');
    }
  }
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => showMainWindow());

  void app.whenReady().then(async () => {
    // Em dev o id é outro: com o mesmo, o Windows liga o atalho do Electron ao app instalado e troca o nome e o ícone dele.
    app.setAppUserModelId(app.isPackaged ? 'io.github.pablozr.lintel' : 'io.github.pablozr.lintel.dev');
    const options = bench ? benchOptions() : smoke ? smokeOptions : {};
    const services = createServices(options);
    applyTheme(services.settings.get().appearance.theme);
    // LINTEL_SMOKE_THEME=light|dark força o tema, para capturar as duas telas no smoke.
    const theme = smoke ? process.env['LINTEL_SMOKE_THEME'] : undefined;
    if (theme === 'light' || theme === 'dark') nativeTheme.themeSource = theme;
    app.on('will-quit', () => {
      services.calls.set(false);
      // Sem pausar: o job fica como `rodando` e retoma do checkpoint ao abrir, como numa queda.
      void services.jobs.discard();
      void services.transcripts.discard();
      services.db.close();
    });
    serveRenderer(join(__dirname, '../renderer/browser'));
    serveMeetingAudio(services.meetings);
    registerIpc(services, options);
    await startServices(services);
    const win = createMainWindow(devServerUrl);
    setupMiniWindow(win, devServerUrl);
    const stayed = confirmCloseWithEdit(win, { discard: () => dropOpenDrafts(services.drafts), forget: () => services.drafts.open.clear() });
    confirmCloseWithJobs(win, [services.jobs, services.transcripts], stayed);
    // Sem a tela que pediu (fechada, recarregada ou caída), a importação para; a janela oculta dela
    // também não deixa o app vivo depois do X.
    const stopImport = () => void cancelRecordingImport(services.meetings);
    stopImporting = () => cancelRecordingImport(services.meetings);
    win.on('closed', stopImport);
    win.webContents.on('render-process-gone', stopImport);
    win.webContents.on('did-start-navigation', (details) => {
      if (details.isMainFrame && !details.isSameDocument) stopImport();
    });
    if (bench) benchUso(services);
    else if (smoke) runSmokeCheck(win, services);
    else startAutoUpdate();
  });

  // Fechado no meio de uma importação, o app só sai depois que ela apagou o que tinha gravado.
  let stopImporting = (): Promise<void> => Promise.resolve();
  app.on('window-all-closed', () => void stopImporting().finally(() => app.quit()));
}
