import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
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
      await win.loadFile(page);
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
      await rm(folder, { recursive: true, force: true, maxRetries: 3 });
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
