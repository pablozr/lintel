import { readFile, stat } from 'node:fs/promises';
import { basename } from 'node:path';
import { dialog } from 'electron';
import { dialogParent } from '../../../platform/dialog-parent';
import type { TranscriptFile } from '../ports';

async function ask(): Promise<string | null> {
  const parent = dialogParent();
  const options: Electron.OpenDialogOptions = {
    title: 'Importar transcrição',
    filters: [{ name: 'Transcrição VTT', extensions: ['vtt'] }],
    properties: ['openFile'],
  };
  const result = parent ? await dialog.showOpenDialog(parent, options) : await dialog.showOpenDialog(options);
  return result.canceled ? null : (result.filePaths[0] ?? null);
}

export class DialogTranscriptFile implements TranscriptFile {
  /** O smoke troca só o seletor; a leitura é a de verdade. */
  constructor(private readonly pick: () => Promise<string | null> = ask) {}

  async choose(maxBytes: number): ReturnType<TranscriptFile['choose']> {
    const path = await this.pick();
    if (!path) return null;
    const info = await stat(path);
    if (!info.isFile()) throw new Error('Escolha um arquivo VTT.');
    // Grande demais nem é lido.
    const bytes = info.size > maxBytes ? null : await readFile(path);
    return { name: basename(path), modifiedAt: info.mtime.toISOString(), bytes };
  }
}
