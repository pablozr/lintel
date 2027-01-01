import { beforeEach, expect, it, vi } from 'vitest';
import { setUnsavedEdit } from './close-window';
import { startAutoUpdate } from './updater';

const { answers, asked, listeners, quitAndInstall } = vi.hoisted(() => ({
  answers: [] as number[],
  asked: [] as string[],
  listeners: new Map<string, (info: object) => Promise<void>>(),
  quitAndInstall: vi.fn(),
}));
vi.mock('electron', () => ({
  app: { isPackaged: true },
  dialog: {
    showMessageBox: async (options: { title: string }) => {
      asked.push(options.title);
      return { response: answers.shift() };
    },
  },
}));
vi.mock('electron-updater', () => ({
  autoUpdater: { on: (name: string, run: (info: object) => Promise<void>) => void listeners.set(name, run), checkForUpdates: async () => null, quitAndInstall },
}));
vi.mock('./window', () => ({ showMainWindow: vi.fn() }));

beforeEach(() => {
  asked.length = 0;
  quitAndInstall.mockClear();
});

it.each([
  ['sem edição, "Reiniciar agora" instala', false, [0], ['Atualização pronta'], 1],
  ['com edição, "Voltar" não chama o instalador', true, [0, 0], ['Atualização pronta', 'Edição não salva'], 0],
  ['com edição, "Descartar e fechar" instala', true, [0, 1], ['Atualização pronta', 'Edição não salva'], 1],
  ['"Depois" não pergunta pela edição nem instala', true, [1], ['Atualização pronta'], 0],
])('%s', async (_, unsaved, replies, questions, installs) => {
  setUnsavedEdit(unsaved);
  answers.splice(0, answers.length, ...replies);
  startAutoUpdate();
  await listeners.get('update-downloaded')!({ version: '9.9.9' });
  expect([asked, quitAndInstall.mock.calls.length]).toEqual([questions, installs]);
});
