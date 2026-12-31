import { describe, expect, it } from 'vitest';
import { searchExcerpt } from './search';

const words = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => `p${from + i}`).join(' ');

describe('searchExcerpt', () => {
  it('devolve a fala curta inteira', () => {
    expect(searchExcerpt('O desconto de março.', ['desconto'])).toBe('O desconto de março.');
  });

  it('recorta a fala longa em volta da palavra, sem ligar para acento nem maiúscula', () => {
    const text = `${words(1, 30)} MARÇO, ${words(31, 60)}`;
    expect(searchExcerpt(text, ['marco'])).toBe(`…${words(27, 30)} MARÇO, ${words(31, 41)}…`);
  });

  it('recorta em volta do termo com pontuação inteiro, não do primeiro pedaço dele', () => {
    const text = `${words(1, 5)} esse ${words(6, 30)} e-mail ${words(31, 60)}`;
    expect(searchExcerpt(text, ['e-mail'])).toContain('e-mail');
  });

  it('sem palavra procurada, mostra o começo', () => {
    expect(searchExcerpt(words(1, 40), [])).toBe(`${words(1, 16)}…`);
  });
});
