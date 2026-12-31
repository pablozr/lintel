import { EventEmitter } from 'node:events';
import type { App, WebContents } from 'electron';
import { expect, it, vi } from 'vitest';
import { crashOnPurpose, watchConsole } from './smoke-console';

const log = (contents: EventEmitter, level: string, message: string) =>
  contents.emit('console-message', { level, message, sourceId: 'app://lintel/main.js', lineNumber: 1 });

it('junta os erros das janelas abertas e das novas, sem os avisos', () => {
  vi.spyOn(process.stderr, 'write').mockReturnValue(true);
  const app = new EventEmitter();
  const main = new EventEmitter();
  const errors = watchConsole(app as unknown as App, [main as unknown as WebContents], 'mini');
  const mini = new EventEmitter();
  app.emit('web-contents-created', {}, mini);

  log(main, 'warning', 'só um aviso');
  log(main, 'error', 'ERROR Error: quebrou');
  log(mini, 'error', 'Uncaught TypeError');
  mini.emit('preload-error', {}, 'mini-preload.js', new Error('sem módulo'));

  expect(errors).toEqual([
    'ERROR Error: quebrou (app://lintel/main.js:1)',
    'Uncaught TypeError (app://lintel/main.js:1)',
    'preload mini-preload.js: sem módulo',
  ]);
  vi.restoreAllMocks();
});

it('a queda do processo da tela conta; só a provocada pelo roteiro é perdoada, uma vez', () => {
  vi.spyOn(process.stderr, 'write').mockReturnValue(true);
  const gone = (win: EventEmitter, reason = 'crashed') => win.emit('render-process-gone', {}, { reason, exitCode: 1 });
  const mini = Object.assign(new EventEmitter(), { getURL: () => 'app://renderer/#mini', forcefullyCrashRenderer: () => gone(mini) });
  const errors = watchConsole(new EventEmitter() as unknown as App, [mini as unknown as WebContents], 'mini');
  const crash = 'o processo da tela caiu (crashed, código 1): app://renderer/#mini';

  gone(mini, 'clean-exit');
  expect(errors).toEqual([]);
  gone(mini);
  expect(errors).toEqual([crash]);
  crashOnPurpose(mini as unknown as WebContents);
  expect(errors).toEqual([crash]);
  gone(mini);
  expect(errors).toEqual([crash, crash]);
  vi.restoreAllMocks();
});

it('a exceção vale só no passo dela e só para a mensagem dela', () => {
  vi.spyOn(process.stderr, 'write').mockReturnValue(true);
  const expected = [{ step: 'mini', message: /^falha de propósito/, reason: 'teste' }];
  const collect = (step: string) => {
    const win = new EventEmitter();
    const errors = watchConsole(new EventEmitter() as unknown as App, [win as unknown as WebContents], step, expected);
    log(win, 'error', 'falha de propósito');
    log(win, 'error', 'outra falha');
    return errors.length;
  };

  expect(collect('mini')).toBe(1);
  expect(collect('janela')).toBe(2);
  vi.restoreAllMocks();
});
