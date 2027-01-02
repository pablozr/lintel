import { type BrowserWindow, dialog } from 'electron';
import type { SqliteJobQueue } from '../platform/jobs';
import { showMainWindow } from './window';

/** A tela avisa quando tem uma edição por salvar: perguntar a ela na hora de fechar falharia com ela travada. */
let unsaved = false;
/** A pessoa já aceitou perder a edição, e a janela está a caminho de fechar. */
let agreed = false;
let asking = false;

export function setUnsavedEdit(on: boolean): void {
  unsaved = on;
  agreed = false;
}

/** `true` se não há edição por salvar ou se a pessoa aceita perdê-la. Uma pergunta por vez. */
export async function confirmLosingEdit(win?: BrowserWindow): Promise<boolean> {
  if (!unsaved || agreed) return true;
  // Minimizada, a janela prenderia a pergunta com ela.
  showMainWindow();
  if (asking) return false;
  asking = true;
  try {
    const options: Electron.MessageBoxOptions = {
      type: 'question',
      buttons: ['Voltar', 'Descartar e fechar'],
      defaultId: 0,
      cancelId: 0,
      noLink: true,
      title: 'Edição não salva',
      message: 'Descartar o que você está editando?',
      detail: 'A mudança nesta transcrição ainda não foi salva.',
    };
    const { response } = await (win ? dialog.showMessageBox(win, options) : dialog.showMessageBox(options));
    return (agreed = response === 1);
  } finally {
    asking = false;
  }
}

/**
 * Fechar com uma edição por salvar pergunta antes. Registre antes de `confirmCloseWithJobs`: quem volta
 * atrás aqui não pode já ter pausado um trabalho. Devolve o que chamar se a janela acabar ficando.
 * O rascunho só sai do disco com a janela fechada: antes disso, "Voltar" na pergunta dos trabalhos ainda a mantém.
 */
export function confirmCloseWithEdit(win: BrowserWindow, drafts: { discard(): void; forget(): void }): () => void {
  win.on('close', (event) => {
    if (!unsaved || agreed) return;
    event.preventDefault();
    void confirmLosingEdit(win).then((yes) => yes && !win.isDestroyed() && win.close());
  });
  // Tela que caiu ou recarregou já não tem o texto.
  win.webContents.on('render-process-gone', () => setUnsavedEdit(false));
  // Só a navegação concluída: a que `will-navigate` barra também começa, e o texto segue na tela.
  win.webContents.on('did-navigate', () => {
    setUnsavedEdit(false);
    // O que a tela anterior editava agora é de outra vez: a pergunta desta não fala dele.
    drafts.forget();
  });
  win.on('closed', () => agreed && drafts.discard());
  return () => void (agreed = false);
}

/**
 * Fechar com um job rodando pergunta o que fazer (ADR-0021):
 * "continuar depois" pausa e retoma ao abrir; "cancelar" para e deixa o job como falhou.
 */
export function confirmCloseWithJobs(win: BrowserWindow, queues: readonly SqliteJobQueue[], stayed: () => void): void {
  let asked = false;
  win.on('close', (event) => {
    // A edição por salvar já segurou a janela e está perguntando.
    if (event.defaultPrevented || asked || !queues.some((q) => q.hasRunning())) return;
    event.preventDefault();
    void (async () => {
      const { response } = await dialog.showMessageBox(win, {
        type: 'question',
        buttons: ['Continuar depois', 'Cancelar o trabalho', 'Voltar'],
        defaultId: 0,
        cancelId: 2,
        title: 'Trabalho em andamento',
        message: 'Há um trabalho em andamento.',
        detail: 'Continuar depois guarda onde ele parou e retoma quando você abrir o Lintel de novo.',
      });
      if (response === 2) return stayed();
      await Promise.all(queues.map((q) => (response === 0 ? q.pause() : q.cancel())));
      asked = true;
      win.close();
    })();
  });
}
