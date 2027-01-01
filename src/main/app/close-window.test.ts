import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { SqliteJobQueue } from '../platform/jobs';
import { confirmCloseWithEdit, confirmCloseWithJobs, confirmLosingEdit, setUnsavedEdit } from './close-window';

const { dialogs, showMainWindow } = vi.hoisted(() => ({
  dialogs: [] as { message: string; answer: (button: number) => Promise<void> }[],
  showMainWindow: vi.fn(),
}));
vi.mock('electron', () => ({
  dialog: {
    showMessageBox: (...args: unknown[]) =>
      new Promise((resolve) => {
        const { message } = args.at(-1) as { message: string };
        dialogs.push({
          message,
          answer: async (response) => {
            resolve({ response });
            await new Promise((done) => setTimeout(done));
          },
        });
      }),
  },
}));
vi.mock('./window', () => ({ showMainWindow }));

type Listener = (event: { defaultPrevented: boolean; preventDefault(): void; isMainFrame?: boolean; isSameDocument?: boolean }) => void;

function emitter() {
  const listeners: [string, Listener][] = [];
  return {
    on: (name: string, listener: Listener) => void listeners.push([name, listener]),
    emit(name: string, extra: object = {}) {
      const event = { defaultPrevented: false, preventDefault: () => void (event.defaultPrevented = true), ...extra };
      for (const [on, listener] of listeners) if (on === name) listener(event);
      return event.defaultPrevented;
    },
  };
}

/** A janela com a ordem do app: primeiro a edição, depois os trabalhos. */
function setup({ running = false } = {}) {
  const jobs = { hasRunning: () => running, pause: vi.fn(async () => void (running = false)), cancel: vi.fn(async () => void (running = false)) };
  const events = emitter();
  const webContents = emitter();
  const win = {
    ...events,
    webContents,
    closed: false,
    isDestroyed: () => win.closed,
    close: () => void (win.closed ||= !events.emit('close')),
  };
  const stayed = confirmCloseWithEdit(win as never);
  confirmCloseWithJobs(win as never, [jobs as unknown as SqliteJobQueue], stayed);
  return { win, jobs };
}

beforeEach(() => {
  dialogs.length = 0;
  setUnsavedEdit(false);
});

// Uma pergunta sem resposta seguraria as do teste seguinte.
afterEach(async () => {
  for (const dialog of dialogs) await dialog.answer(0);
});

it('sem nada por salvar, a janela fecha direto, e com trabalho rodando a pergunta é só a dele', async () => {
  const quiet = setup();
  quiet.win.close();
  expect([quiet.win.closed, dialogs.length]).toEqual([true, 0]);
  const busy = setup({ running: true });
  busy.win.close();
  expect(dialogs.map((d) => d.message)).toEqual(['Há um trabalho em andamento.']);
  await dialogs[0]!.answer(0);
  expect([busy.win.closed, busy.jobs.pause.mock.calls.length]).toEqual([true, 1]);
});

it.each([
  ['Voltar', 0, false],
  ['Descartar e fechar', 1, true],
])('com uma correção por salvar, fechar pergunta antes: %s', async (_, button, closed) => {
  setUnsavedEdit(true);
  const { win } = setup();
  win.close();
  expect([win.closed, dialogs.map((d) => d.message)]).toEqual([false, ['Descartar o que você está editando?']]);
  await dialogs[0]!.answer(button);
  expect(win.closed).toBe(closed);
});

it('fechar várias vezes mostra uma pergunta só, e depois do "Voltar" ela vem de novo', async () => {
  setUnsavedEdit(true);
  const { win } = setup();
  for (let i = 0; i < 5; i++) win.close();
  expect([win.closed, dialogs.length]).toEqual([false, 1]);
  await dialogs[0]!.answer(0);
  win.close();
  expect([win.closed, dialogs.length]).toEqual([false, 2]);
});

it('com trabalho rodando, a edição pergunta primeiro: voltar não pausa nada', async () => {
  setUnsavedEdit(true);
  const { win, jobs } = setup({ running: true });
  win.close();
  await dialogs[0]!.answer(0);
  expect([dialogs.length, jobs.pause.mock.calls.length, win.closed]).toEqual([1, 0, false]);
});

it('descartar e depois continuar o trabalho fecha com uma pergunta de cada', async () => {
  setUnsavedEdit(true);
  const { win } = setup({ running: true });
  win.close();
  await dialogs[0]!.answer(1);
  expect(dialogs[1]!.message).toBe('Há um trabalho em andamento.');
  await dialogs[1]!.answer(0);
  expect([win.closed, dialogs.length]).toEqual([true, 2]);
});

it('quem descartou e voltou na pergunta do trabalho continua com o texto, e a próxima saída pergunta por ele', async () => {
  setUnsavedEdit(true);
  const { win } = setup({ running: true });
  win.close();
  await dialogs[0]!.answer(1);
  await dialogs[1]!.answer(2);
  expect(win.closed).toBe(false);
  win.close();
  expect(dialogs[2]!.message).toBe('Descartar o que você está editando?');
});

it.each(['render-process-gone', 'did-start-navigation'])('depois de %s não há mais texto para perder', (gone) => {
  setUnsavedEdit(true);
  const { win } = setup();
  win.webContents.emit('did-start-navigation', { isMainFrame: true, isSameDocument: true });
  win.webContents.emit('did-start-navigation', { isMainFrame: false, isSameDocument: false });
  win.close();
  expect([win.closed, dialogs.length]).toEqual([false, 1]);
  const other = setup();
  other.win.webContents.emit(gone, { isMainFrame: true, isSameDocument: false });
  other.win.close();
  expect([other.win.closed, dialogs.length]).toEqual([true, 1]);
});

it('a correção que termina de gravar com a pergunta aberta: voltar fica, e fechar de novo não pergunta', async () => {
  setUnsavedEdit(true);
  const { win } = setup();
  win.close();
  setUnsavedEdit(false);
  await dialogs[0]!.answer(0);
  expect(win.closed).toBe(false);
  win.close();
  expect([win.closed, dialogs.length]).toEqual([true, 1]);
});

it('reiniciar para atualizar pergunta pela edição antes de chamar o instalador', async () => {
  expect(await confirmLosingEdit()).toBe(true);
  setUnsavedEdit(true);
  const answer = confirmLosingEdit();
  expect(showMainWindow).toHaveBeenCalled();
  await dialogs[0]!.answer(0);
  expect(await answer).toBe(false);
});
