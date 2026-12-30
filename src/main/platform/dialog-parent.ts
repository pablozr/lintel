import { BrowserWindow } from 'electron';

/** Pai dos diálogos: a janela em foco, menos a mini de gravação (a única sempre no topo). */
export function dialogParent(): BrowserWindow | null {
  const focused = BrowserWindow.getFocusedWindow();
  if (!focused?.isAlwaysOnTop()) return focused;
  return BrowserWindow.getAllWindows().find((w) => w.isVisible() && !w.isAlwaysOnTop()) ?? null;
}
