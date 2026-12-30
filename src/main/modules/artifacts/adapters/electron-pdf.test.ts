import type * as FsPromises from 'node:fs/promises';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ElectronPdfPrinter } from './electron-pdf';

const state = vi.hoisted(() => ({ temp: '', loaded: [] as string[], printError: null as Error | null, rmError: null as Error | null }));

vi.mock('electron', () => ({
  app: { getPath: () => state.temp },
  dialog: {},
  BrowserWindow: class {
    webContents = {
      printToPDF: async () => {
        if (state.printError) throw state.printError;
        return new Uint8Array([37]);
      },
    };
    loadURL = async (url: string) => void state.loaded.push(url);
    loadFile = async (path: string) => void state.loaded.push(path);
    destroy = () => undefined;
  },
}));
vi.mock('../../../platform/dialog-parent', () => ({ dialogParent: () => null }));
vi.mock('node:fs/promises', async (original) => {
  const fs = await original<typeof FsPromises>();
  return { ...fs, rm: async (...args: Parameters<typeof fs.rm>) => (state.rmError ? Promise.reject(state.rmError) : fs.rm(...args)) };
});

let folder = '';

beforeEach(async () => {
  const fs = await vi.importActual<typeof FsPromises>('node:fs/promises');
  folder = await fs.mkdtemp(`${tmpdir()}/lintel-pdf-teste-%41-`);
  Object.assign(state, { temp: folder, loaded: [], printError: null, rmError: null });
});
afterEach(async () => {
  state.rmError = null;
  await rm(folder, { recursive: true, force: true });
});

const busy = () => Object.assign(new Error('EBUSY: resource busy or locked'), { code: 'EBUSY' });

it('o PDF pronto não se perde quando a pasta temporária fica presa', async () => {
  state.rmError = busy();
  await expect(new ElectronPdfPrinter().print('<p>a</p>', '')).resolves.toEqual(new Uint8Array([37]));
});

it('a limpeza que falha não esconde o erro da impressão', async () => {
  state.rmError = busy();
  state.printError = new Error('Printing failed');
  await expect(new ElectronPdfPrinter().print('<p>a</p>', '')).rejects.toThrow('Printing failed');
});

// O `loadFile` do Electron não escapa o `%`: `%41` no caminho viraria `A` (ERR_FILE_NOT_FOUND).
it('carrega a página por uma URL de arquivo com o % escapado', async () => {
  await new ElectronPdfPrinter().print('<p>a</p>', '');
  const page = state.loaded[0]!;
  expect(page).toContain('%2541');
  expect(page.startsWith(pathToFileURL(folder).href)).toBe(true);
});
