import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { app, BrowserWindow, dialog } from 'electron';
import { dialogParent } from '../../../platform/dialog-parent';
import type { PdfPrinter, PdfTarget } from '../ports';

/** Carrega a página numa janela oculta, sem JavaScript, e imprime em A4 com o rodapé de cada página. */
export class ElectronPdfPrinter implements PdfPrinter {
  async print(html: string, footer: string): Promise<Uint8Array> {
    // Por arquivo, e não por URL `data:`: o Chromium recusa URL acima de 2 MB.
    const folder = await mkdtemp(join(app.getPath('temp'), 'lintel-pdf-'));
    const win = new BrowserWindow({
      show: false,
      webPreferences: { javascript: false, sandbox: true, contextIsolation: true, nodeIntegration: false },
    });
    try {
      const page = join(folder, 'documento.html');
      await writeFile(page, html, 'utf8');
      // E não por `loadFile`: ele não escapa o `%`, e um `%41` no caminho viraria `A`.
      await win.loadURL(pathToFileURL(page).href);
      return await win.webContents.printToPDF({
        pageSize: 'A4',
        printBackground: true,
        preferCSSPageSize: true,
        displayHeaderFooter: true,
        headerTemplate: '<span></span>',
        footerTemplate: footer,
      });
    } finally {
      win.destroy();
      // A pasta presa (antivírus, EBUSY) não pode custar o PDF pronto nem tomar o lugar do erro da impressão.
      await rm(folder, { recursive: true, force: true, maxRetries: 3 }).catch((error: unknown) => console.warn(`Ficou uma pasta temporária: ${folder}`, error));
    }
  }
}

/** O seletor "Salvar como" do Windows, na pasta de documentos, com o tipo da extensão sugerida. */
export class DialogPdfTarget implements PdfTarget {
  constructor(private readonly defaultDir: () => string) {}

  async choose(defaultName: string): Promise<string | null> {
    const parent = dialogParent();
    const extension = extname(defaultName).slice(1);
    const options = {
      title: `Exportar ${extension.toUpperCase()}`,
      defaultPath: join(this.defaultDir(), defaultName),
      filters: [{ name: extension.toUpperCase(), extensions: [extension] }],
    };
    const result = parent ? await dialog.showSaveDialog(parent, options) : await dialog.showSaveDialog(options);
    return result.canceled || !result.filePath ? null : result.filePath;
  }

  async write(path: string, bytes: Uint8Array): Promise<void> {
    await writeFile(path, bytes);
  }
}
