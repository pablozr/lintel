import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { dialog } from 'electron';
import { dialogParent } from '../../../platform/dialog-parent';
import type { VoiceBackupFile } from '../ports';

const filters = [{ name: 'Vozes do Lintel', extensions: ['lintelvozes'] }];

export class DialogVoiceBackupFile implements VoiceBackupFile {
  constructor(private readonly defaultDir: () => string) {}

  async chooseTarget(defaultName: string): Promise<string | null> {
    const parent = dialogParent();
    const options = { title: 'Salvar cópia das vozes', defaultPath: join(this.defaultDir(), defaultName), filters };
    const result = parent ? await dialog.showSaveDialog(parent, options) : await dialog.showSaveDialog(options);
    return result.canceled || !result.filePath ? null : result.filePath;
  }

  async chooseSource(): Promise<string | null> {
    const parent = dialogParent();
    const options: Electron.OpenDialogOptions = { title: 'Restaurar cópia das vozes', defaultPath: this.defaultDir(), filters, properties: ['openFile'] };
    const result = parent ? await dialog.showOpenDialog(parent, options) : await dialog.showOpenDialog(options);
    return result.canceled ? null : (result.filePaths[0] ?? null);
  }

  async write(path: string, bytes: Uint8Array): Promise<void> {
    await writeFile(path, bytes);
  }

  async read(path: string): Promise<Uint8Array> {
    return readFile(path);
  }
}
