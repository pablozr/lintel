import { app, dialog } from 'electron';
import electronUpdater from 'electron-updater';

/** Checa ao abrir, baixa em segundo plano e pergunta antes de reiniciar (ADR-0013). */
export function startAutoUpdate(): void {
  if (!app.isPackaged) return;
  const { autoUpdater } = electronUpdater;

  autoUpdater.on('update-downloaded', async (info) => {
    const { response } = await dialog.showMessageBox({
      type: 'info',
      buttons: ['Reiniciar agora', 'Depois'],
      defaultId: 0,
      cancelId: 1,
      title: 'Atualização pronta',
      message: `A versão ${info.version} do Lintel foi baixada.`,
      detail: 'Reiniciar para atualizar? Se escolher depois, ela é instalada quando você fechar o app.',
    });
    if (response === 0) autoUpdater.quitAndInstall();
  });
  autoUpdater.on('error', (error) => console.error('[updater]', error));

  void autoUpdater.checkForUpdates();
}
