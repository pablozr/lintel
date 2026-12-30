import { stat } from 'node:fs/promises';
import { basename } from 'node:path';
import { dialog } from 'electron';
import { dialogParent } from '../../../platform/dialog-parent';
import { RECORDING_EXTENSIONS } from '../domain/audio-import';
import type { RecordingFile } from '../ports';
import { wavTruncated } from './wav-truncated';

async function ask(): Promise<string | null> {
  const parent = dialogParent();
  const options: Electron.OpenDialogOptions = {
    title: 'Importar gravação',
    filters: [{ name: 'Áudio ou vídeo', extensions: RECORDING_EXTENSIONS }],
    properties: ['openFile'],
  };
  const result = parent ? await dialog.showOpenDialog(parent, options) : await dialog.showOpenDialog(options);
  return result.canceled ? null : (result.filePaths[0] ?? null);
}

export class DialogRecordingFile implements RecordingFile {
  /** O smoke troca só o seletor. */
  constructor(private readonly pick: () => Promise<string | null> = ask) {}

  async choose(): ReturnType<RecordingFile['choose']> {
    const path = await this.pick();
    if (!path) return null;
    const info = await stat(path);
    if (!info.isFile()) throw new Error('Escolha um arquivo de áudio ou vídeo.');
    return { name: basename(path), modifiedAt: info.mtime.toISOString(), path, truncated: await wavTruncated(path) };
  }
}
