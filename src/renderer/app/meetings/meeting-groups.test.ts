import { expect, it } from 'vitest';
import { byMonth } from './meeting-groups';

const at = (id: string, startedAt: string) => ({ id, startedAt });
const now = new Date(2027, 0, 20);
const summary = (meetings: ReturnType<typeof at>[]) => byMonth(meetings, now).map((g) => [g.label, g.meetings.map((m) => m.id)]);

it('sem reuniões não há mês', () => {
  expect(summary([])).toEqual([]);
});

it('uma reunião fica no mês dela', () => {
  expect(summary([at('a', new Date(2027, 0, 5).toISOString())])).toEqual([['Janeiro', ['a']]]);
});

it('muitas reuniões se agrupam na ordem recebida, com o ano quando não é o atual', () => {
  const meetings = [
    at('a', new Date(2027, 0, 12).toISOString()),
    at('b', new Date(2027, 0, 5).toISOString()),
    at('c', new Date(2026, 11, 17).toISOString()),
    at('d', new Date(2026, 0, 2).toISOString()),
  ];
  expect(summary(meetings)).toEqual([['Janeiro', ['a', 'b']], ['Dezembro de 2026', ['c']], ['Janeiro de 2026', ['d']]]);
});

it('data ilegível não some da lista', () => {
  expect(summary([at('a', 'x')])).toEqual([['Sem data', ['a']]]);
});
