import { app, dialog } from 'electron';
import { autoUpdater } from 'electron-updater';
import { confirmLosingEdit } from './close-window';

/** Checa ao abrir, baixa em segundo plano e pergunta antes de reiniciar (ADR-0013). */
export function startAutoUpdate(): void {
  if (!app.isPackaged) return;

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
    // O instalador abre antes de o app fechar: a pergunta tem de vir antes dele.
    if (response === 0 && (await confirmLosingEdit())) autoUpdater.quitAndInstall();
  });
  autoUpdater.on('error', (error) => console.error('[updater]', error));

  void autoUpdater.checkForUpdates();
}
