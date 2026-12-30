import { expect, test } from 'vitest';
import { Confirm } from './confirm';

const question = { title: 'Apagar?', text: 'Não volta.', action: 'Apagar' };

test('a resposta fecha a pergunta e chega a quem perguntou', async () => {
  const confirm = new Confirm();
  const answer = confirm.ask(question);
  expect(confirm.question()).toEqual(question);
  confirm.answer(true);
  expect(await answer).toBe(true);
  expect(confirm.question()).toBeNull();
});

test('uma segunda pergunta responde "não" à primeira', async () => {
  const confirm = new Confirm();
  const first = confirm.ask(question);
  const second = confirm.ask({ ...question, title: 'Arquivar?' });
  expect(await first).toBe(false);
  expect(confirm.question()?.title).toBe('Arquivar?');
  confirm.answer(true);
  expect(await second).toBe(true);
});
