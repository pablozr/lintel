import { describe, expect, it } from 'vitest';
import { hotwords, readTokens } from './hotwords';

const tokens = readTokens(['<unk> 0', '▁S 1', '▁P 2', 'ro 3', '▁Pro 4', 'he 5', 'us 6', '▁ 7', 'S 8', 'A 9', 'P 10', 'r 11', 'o 12', 't 13', 'h 14', 'e 15', 'u 16', 's 17', '/ 18', ''].join('\r\n'));

describe('hotwords', () => {
  it('divide cada termo nos tokens do modelo, com o peso', () => {
    expect(hotwords(['SAP', 'Protheus'], tokens, 3)).toBe('▁S A P :3/▁Pro t he us :3');
  });

  it('um termo de duas palavras é uma frase só', () => {
    expect(hotwords(['  SAP  Pro '], tokens, 2)).toBe('▁S A P ▁Pro :2');
  });

  it('deixa de fora o termo que o modelo não escreve e o que quebraria a lista', () => {
    expect(hotwords(['SAPñ', 'S/A', 'SAP'], tokens, 3)).toBe('▁S A P :3');
    expect(hotwords(['ñ', ' '], tokens)).toBeUndefined();
    expect(hotwords([], tokens)).toBeUndefined();
  });
});
