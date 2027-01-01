/// <reference lib="dom" />
import { signal } from '@angular/core';
import { describe, expect, it, vi } from 'vitest';
import { click } from '../core/last-click';
import { MeetingNav } from '../meetings/meeting-nav';
import { Palette } from './palette';
import { byGroup, emptyText, matches, pieces } from './palette-text';

const found = (excerpt: string, query: string) => pieces(excerpt, query).filter((p) => p.hit).map((p) => p.text);

describe('trecho em destaque', () => {
  it('marca o começo das palavras procuradas, sem ligar para acento e caixa', () => {
    expect(found('A aprovação do GERENTE é o que vale.', 'aprovacao gerê')).toEqual(['aprovação', 'GERENTE'.slice(0, 4)]);
    // Acento solto (NFD), como pode vir de um arquivo.
    expect(found('Em marc\u0327o sai.', 'março')).toEqual(['marc\u0327o']);
  });

  it('termo com pontuação no meio vale como sequência, igual à busca', () => {
    expect(found('Ele enviou o e-mail em março', 'e-mail')).toEqual(['e-mail']);
    expect(found('Em 10 de março vence R$ 1.500 às 15h', '1.500')).toEqual(['1.500']);
    expect(found('O preço do pré-venda e a preparação da venda', 'pré-ven')).toEqual(['pré-ven']);
    expect(found('Tudo certo...', '...')).toEqual([]);
  });

  it('devolve o texto inteiro, em pedaços, sem tratar nada como HTML', () => {
    const excerpt = 'Põe <img src=x onerror=alert(1)> no desconto.';
    const parts = pieces(excerpt, 'img desc');
    expect(parts.map((p) => p.text).join('')).toBe(excerpt);
    expect(found(excerpt, 'img desc')).toEqual(['img', 'desc']);
  });

  it('não marca o meio da palavra nem nada quando não há o que procurar', () => {
    expect(found('O reajuste fica.', 'juste')).toEqual([]);
    expect(pieces('O reajuste fica.', '  ')).toEqual([{ text: 'O reajuste fica.', hit: false }]);
  });
});

it('a busca de nomes ignora acento e caixa', () => {
  expect(matches('Migração do estoque', 'MIGRACAO')).toBe(true);
  expect(matches('Portal', 'estoque')).toBe(false);
});

it('os grupos saem na ordem da tela: projetos, etapas, ações e falas', () => {
  const entry = (group: string, label: string) => ({ group, label });
  const groups = byGroup(
    [entry('Projetos', 'a'), entry('Projetos', 'b')],
    [entry('Etapas de a', 'Ata')],
    [entry('Ações', 'Novo projeto')],
    [entry('Falas', 'oi')],
  );
  expect(groups.map((e) => e.label)).toEqual(['a', 'b', 'Ata', 'Novo projeto', 'oi']);
});

it('sem resultado diz o que tentar', () => {
  expect(emptyText(' xyz ', false)).toBe('Nada com “xyz”. Tente uma palavra que alguém disse na reunião.');
  expect(emptyText('xyz', true)).toBe('Nada com “xyz” nestes filtros. Tente outra palavra ou outro período.');
  expect(emptyText('', true)).toBe('Nenhuma fala com estes filtros. Tente outro falante ou um período maior.');
});

function palette() {
  const state = {
    ws: { paletteOpen: signal(true) },
    results: signal(['a', 'b', 'c']),
    index: signal(0),
    query: signal(''),
    speaker: signal(''),
    from: signal(''),
    to: signal(''),
    options: signal([]),
    returnTo: null as HTMLElement | null,
    chosen: [] as string[],
    choose(entry: string) {
      this.chosen.push(entry);
    },
    close: Palette.prototype['close'],
    move: Palette.prototype['move'],
  };
  const press = (key: string) =>
    Palette.prototype['onKey'].call(state as never, { key, ctrlKey: false, target: null, preventDefault: () => {} } as unknown as KeyboardEvent);
  return { state, press };
}

it('as setas percorrem a lista na ordem, dando a volta, e Enter abre o marcado', () => {
  const { state, press } = palette();
  press('ArrowDown');
  press('ArrowDown');
  press('ArrowDown');
  expect(state.index()).toBe(0);
  press('ArrowUp');
  press('Enter');
  expect(state.chosen).toEqual(['c']);
});

it('Esc fecha e devolve o foco a quem abriu', () => {
  const { state, press } = palette();
  const opener = { isConnected: true, focus: vi.fn(), closest: () => null };
  Palette.prototype['remember'].call(state as never, { relatedTarget: opener } as unknown as FocusEvent);
  press('Escape');
  expect(state.ws.paletteOpen()).toBe(false);
  expect(opener.focus).toHaveBeenCalledTimes(1);
  // Sem isto, devolver o foco rolaria a página até quem abriu.
  expect(opener.focus).toHaveBeenCalledWith({ preventScroll: true });
  expect(state.returnTo).toBeNull();
});

it('a fala achada abre depois da etapa Reunião: antes disso, outra etapa a mostraria nas Fontes', async () => {
  let arrived!: () => void;
  const open = vi.fn(() => new Promise<void>((resolve) => (arrived = resolve)));
  const nav = new MeetingNav();
  const reading = vi.spyOn(nav, 'open');
  const state = { ws: { open }, nav };
  Palette.prototype['openLine'].call(state as never, { projectId: 'A', meetingId: 'm', start: 5, text: 'oi' } as never);
  expect([open.mock.calls[0], reading.mock.calls]).toEqual([['A', 'reunioes'], []]);
  arrived();
  await Promise.resolve();
  expect(reading).toHaveBeenCalledWith('A', 'm', 5, 'oi');
});

it('com uma correção por salvar, a fala achada só troca de projeto depois de a pessoa aceitar perder', async () => {
  const open = vi.fn(() => Promise.resolve());
  const nav = new MeetingNav();
  nav.open('A', 'm');
  const choose = () => Palette.prototype['openLine'].call({ ws: { open }, nav } as never, { projectId: 'B', meetingId: 'n', start: 5, text: 'oi' } as never);
  nav.guard = () => Promise.resolve(false);
  choose();
  await Promise.resolve();
  expect([open.mock.calls, nav.reading()?.meetingId]).toEqual([[], 'm']);
  nav.guard = () => Promise.resolve(true);
  choose();
  await vi.waitFor(() => expect(nav.reading()?.meetingId).toBe('n'));
  expect(open).toHaveBeenCalledTimes(1);
});

it('marca até o fim de um caractere com variante, sem partir o par no meio', () => {
  expect(found('葛\u{E0100}城市', '葛')).toEqual(['葛\u{E0100}']);
  expect(found('葛\u{E0100}城市', '葛\u{E0100}城')).toEqual(['葛\u{E0100}城']);
  expect(found('\u{20BB7}野家', '\u{20BB7}')).toEqual(['\u{20BB7}']);
});

it('a fala escolhida não abre se houve outro clique enquanto o projeto era lido', async () => {
  let read!: () => void;
  const nav = new MeetingNav();
  const open = vi.fn();
  nav.open = open;
  const ws = { open: () => new Promise<void>((resolve) => (read = resolve)) };
  Palette.prototype['openLine'].call({ ws, nav } as never, { projectId: 'A', meetingId: 'm', start: 5, text: 'x' } as never);
  click();
  read();
  await Promise.resolve();
  await Promise.resolve();
  expect(open).not.toHaveBeenCalled();
});
