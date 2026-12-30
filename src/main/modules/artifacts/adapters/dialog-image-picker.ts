import { readFile, stat } from 'node:fs/promises';
import { dialog, type OpenDialogOptions } from 'electron';
import { dialogParent } from '../../../platform/dialog-parent';
import type { ImagePicker } from '../ports';

export class DialogImagePicker implements ImagePicker {
  async choose(maxBytes: number): Promise<Uint8Array | null> {
    const parent = dialogParent();
    const options: OpenDialogOptions = { properties: ['openFile'], filters: [{ name: 'Imagem PNG ou JPEG', extensions: ['png', 'jpg', 'jpeg'] }] };
    const { filePaths } = parent ? await dialog.showOpenDialog(parent, options) : await dialog.showOpenDialog(options);
    const [path] = filePaths;
    if (!path) return null;
    // O tamanho é conferido antes de ler: um arquivo enorme não entra na memória.
    if ((await stat(path)).size > maxBytes) throw new Error('A imagem passa de 1 MB. Escolha uma menor.');
    return readFile(path);
  }
}
