import '@angular/compiler';
import { expect, it } from 'vitest';
import type { DiffFile } from '../../../shared/contracts';
import { bulleted } from '../../../shared/line-format';
import { changeSummary } from './version-diff';

const file = (change: DiffFile['change'], ...kinds: DiffFile['lines'][number]['kind'][]): DiffFile => ({
  path: 'requisitos.md',
  change,
  lines: kinds.map((kind) => ({ kind, text: 'texto' })),
});

it.each([
  [file('mudou', 'igual', 'saiu', 'entrou', 'entrou', 'salto'), '2 linhas entraram, 1 saiu'],
  [file('mudou', 'entrou'), '1 linha entrou'],
  [file('mudou', 'saiu', 'saiu'), '2 linhas saíram'],
  [file('novo', 'entrou', 'entrou'), 'novo, 2 linhas'],
  [file('apagado', 'saiu'), 'apagado, 1 linha'],
  [file('mudou'), 'mudou'],
])('resume o que mudou no arquivo', (changed, text) => {
  expect(changeSummary(changed)).toBe(text);
});

it('linha em branco não entra na conta', () => {
  const changed = file('mudou', 'entrou', 'entrou');
  changed.lines[1]!.text = '  ';
  expect(changeSummary(changed)).toBe('1 linha entrou');
});

it('o hífen da lista vira marcador, para não parecer o sinal de linha que saiu', () => {
  const changed = file('mudou', 'saiu', 'entrou', 'igual', 'igual');
  ['- RF-01 a - b', '  - filho', '-sem espaço', '---'].forEach((text, i) => (changed.lines[i]!.text = text));
  expect(bulleted([changed])[0]!.lines.map((line) => line.text)).toEqual(['• RF-01 a - b', '  • filho', '-sem espaço', '---']);
});

it('trocar o asterisco da lista por hífen continua visível', () => {
  const changed = file('mudou', 'saiu', 'entrou');
  ['* o boleto', '- o boleto'].forEach((text, i) => (changed.lines[i]!.text = text));
  expect(bulleted([changed])[0]!.lines.map((line) => line.text)).toEqual(['* o boleto', '• o boleto']);
});
