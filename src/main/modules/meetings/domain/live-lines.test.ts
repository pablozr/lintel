import { beforeEach, describe, expect, it } from 'vitest';
import { LINE_CHARS, LiveLines, type LiveEvent, type LiveWord } from './live-lines';

/** Palavras de 0,3 s, uma a cada 0,4 s, a partir de `start`. */
const words = (text: string, start: number): LiveWord[] =>
  text.split(' ').map((w, i) => ({ text: w, start: start + i * 0.4, end: start + i * 0.4 + 0.3 }));
const firm = (text: string, start: number): LiveEvent => ({ type: 'firmes', words: words(text, start) });
const guess = (text: string, start: number): LiveEvent => ({ type: 'provisorias', words: text ? words(text, start) : [] });

let lines: LiveLines;
const mic = (...events: LiveEvent[]) => {
  lines.hear('mic', 'mic', events);
  return lines.take();
};
beforeEach(() => void (lines = new LiveLines()));

describe('linhas ao vivo', () => {
  it('o palpite aparece na hora, é trocado inteiro e vira texto firme na mesma linha', () => {
    expect(mic(guess('oi marinho', 1))).toEqual([{ id: 'mic-1', track: 'mic', at: 1, text: '', partial: 'oi marinho' }]);
    expect(mic(guess('oi marina tudo', 1))).toEqual([{ id: 'mic-1', track: 'mic', at: 1, text: '', partial: 'oi marina tudo' }]);
    expect(mic(firm('oi marina', 1), guess('tudo bem', 1.8))).toEqual([
      { id: 'mic-1', track: 'mic', at: 1, text: 'oi marina', partial: 'tudo bem' },
    ]);
  });

  it('só entrega o que mudou', () => {
    mic(guess('oi', 1));
    expect(mic(guess('oi', 1))).toEqual([]);
    expect(mic()).toEqual([]);
  });

  it('um palpite abandonado sai vazio, para a tela tirar a linha, e a fala seguinte começa outra', () => {
    mic(guess('duas', 3));
    expect(mic(guess('', 0))).toEqual([{ id: 'mic-1', track: 'mic', at: 3, text: '', partial: '' }]);
    expect(mic(guess('horas', 9))).toMatchObject([{ id: 'mic-2', at: 9 }]);
  });

  it('a linha fecha no fim da frase, e as palavras atrasadas ainda entram nela', () => {
    mic(firm('tudo', 1), { type: 'fim', at: 2 });
    expect(mic(firm('bem?', 1.5))).toMatchObject([{ id: 'mic-1', text: 'tudo bem?' }]);
    expect(mic(firm('tudo', 2.2))).toMatchObject([{ id: 'mic-2', text: 'tudo' }]);
  });

  it('fecha numa pausa longa, sem deixar palpite preso na linha de cima', () => {
    mic(firm('bom dia', 1), guess('gente', 1.8));
    expect(mic(firm('vamos', 5))).toMatchObject([
      { id: 'mic-1', text: 'bom dia', partial: '' },
      { id: 'mic-2', at: 5, text: 'vamos' },
    ]);
  });

  it('uma fala longa quebra no fim da frase; sem ponto, no dobro do tamanho', () => {
    const long = Array.from({ length: LINE_CHARS / 5 }, () => 'isso').join(' ');
    mic(firm(`${long}. fim`, 0));
    mic(firm('sem ponto', 18));
    const out = mic(firm(Array.from({ length: LINE_CHARS / 2 }, () => 'isso').join(' '), 19));
    expect(out).toHaveLength(2);
    expect(out[0]!.text.length).toBeLessThan(LINE_CHARS * 2 + 5);
  });

  it('cada trilha tem a sua linha, e a que parou de ser ouvida perde só o palpite', () => {
    lines.hear('mic', 'mic', [firm('oi', 1)]);
    lines.hear('sistema', 'sistema', [firm('olá', 1.1), guess('como vai', 1.5)]);
    expect(lines.take().map((l) => [l.id, l.track])).toEqual([['mic-1', 'mic'], ['sistema-2', 'sistema']]);
    lines.drop('sistema');
    lines.hear('mic', null, [firm('tudo', 9)]);
    expect(lines.take()).toEqual([
      { id: 'sistema-2', track: 'sistema', at: 1.1, text: 'olá', partial: '' },
      { id: 'mic-3', track: null, at: 9, text: 'tudo', partial: '' },
    ]);
  });
});
