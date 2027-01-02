import '@angular/compiler';
import { Injector, runInInjectionContext, signal } from '@angular/core';
import { expect, it, vi } from 'vitest';
import { ReplaceWordsDialog } from './replace-words-dialog';

// Sem DOM: o efeito que abre a caixa não roda.
vi.mock('@angular/core', async (original) => ({ ...await original<typeof import('@angular/core')>(), effect: () => {} }));

function setup(busy: boolean) {
  const dialog = runInInjectionContext(Injector.create({ providers: [] }), () => new ReplaceWordsDialog());
  Object.assign(dialog, {
    busy: signal(busy),
    lines: signal([{ start: 0, end: 1, speaker: 'me', text: 'velha' }]),
    labels: signal(new Map()),
    start: signal({ term: 'velha', replacement: 'nova', skip: null }),
  });
  return dialog;
}

it('o botão diz o que vai mudar e, enquanto grava, que está salvando', () => {
  expect([setup(false)['confirmLabel'](), setup(true)['confirmLabel']()]).toEqual(['Substituir em 1 fala', 'Salvando…']);
});

it('a caixa fecha mesmo com o salvamento pendurado', () => {
  const dialog = setup(true);
  const closed = vi.fn();
  dialog.closed.subscribe(closed);
  dialog['close']();
  expect(closed).toHaveBeenCalled();
});

it('digitar e desfazer não deixa nada por salvar, a não ser depois de uma troca confirmada que falhou', () => {
  const told = (error: string | null) => {
    const dialog = setup(false);
    Object.assign(dialog, { error: signal(error) });
    const typed: boolean[] = [];
    dialog.typed.subscribe((value) => typed.push(value));
    for (const text of ['nov', 'nova']) {
      dialog['replacement'].set(text);
      dialog['tellTyped']();
    }
    return typed;
  };
  expect(told(null)).toEqual([true, false]);
  expect(told('Não deu para gravar.')).toEqual([true, true]);
});
