/// <reference lib="dom" />
import { Injector, runInInjectionContext } from '@angular/core';
import { expect, it, vi } from 'vitest';
import type { MiniState } from '../../../shared/contracts';
import { LINTEL_API } from '../core/api';
import { MiniRecording } from './mini-recording';

const state: MiniState = { elapsed: 65, mic: 0, sistema: 0, stopping: false, project: 'P', notes: 0, error: null };

function setup() {
  let send!: (state: MiniState | null) => void;
  const mini = {
    onState: (listener: typeof send) => (send = listener),
    current: async () => undefined,
    command: vi.fn(async () => undefined),
    close: vi.fn(async () => undefined),
  };
  const injector = Injector.create({ providers: [{ provide: LINTEL_API, useValue: { mini } }] });
  const view = runInInjectionContext(injector, () => new MiniRecording());
  const field = { value: '  decisão  ' } as HTMLInputElement;
  return { view, mini, field, send };
}

it('só limpa o campo quando a nota entrou', () => {
  const { view, mini, field, send } = setup();
  send(state);
  view['addNote'](field);
  view['addNote'](field);
  expect(mini.command.mock.calls).toEqual([[{ type: 'nota', text: 'decisão' }]]);
  expect(field.value).toBe('  decisão  ');
  send({ ...state, notes: 1 });
  expect(field.value).toBe('');
  expect(view['status']()).toBe('Nota gravada em 01:05.');
});

it('não perde o texto em silêncio quando a gravação está parando ou acabou', () => {
  const { view, mini, field, send } = setup();
  send({ ...state, stopping: true });
  view['addNote'](field);
  expect(mini.command).not.toHaveBeenCalled();
  expect(view['status']()).toContain('não entrou');
  view['draft'].set(field.value);
  send(null);
  expect(mini.close).not.toHaveBeenCalled();
  expect(view['status']()).toContain('Copie');
  view['draft'].set('');
  send(null);
  expect(mini.close).toHaveBeenCalledOnce();
});

it('uma nota que não entrou antes do fim não trava a próxima', () => {
  const { view, mini, field, send } = setup();
  send(state);
  view['addNote'](field);
  send({ ...state, stopping: true });
  expect(view['status']()).toContain('não entrou');
  expect(field.value).toBe('  decisão  ');
  send(state);
  view['addNote'](field);
  expect(mini.command).toHaveBeenCalledTimes(2);
});

it('a falha de disco não esconde o aviso de que a nota não entrou', () => {
  const { view, field, send } = setup();
  send(state);
  view['addNote'](field);
  send({ ...state, stopping: true, error: 'Não deu para gravar no disco: cheio' });
  expect(view['messages']().map((m) => m.text)).toEqual(['Não deu para gravar no disco: cheio', expect.stringContaining('não entrou')]);
});

it('mostra a falha da gravação e não fecha sozinha depois dela', () => {
  const { view, mini, send } = setup();
  send({ ...state, error: 'Não deu para gravar no disco: cheio' });
  expect(view['error']()).toContain('disco');
  send(null);
  expect(view['error']()).toContain('disco');
  expect(mini.close).not.toHaveBeenCalled();
});
