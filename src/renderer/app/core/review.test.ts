import { describe, expect, it } from 'vitest';
import { parseMarkdown } from '../../../shared/markdown';
import { blockText, reviewMessage, type ReviewComment } from './review';

const label = (path: string) => path.replace(/\.md$/, '');

describe('blockText', () => {
  it('tira a marcação e junta os itens da lista', () => {
    const [heading, paragraph, list] = parseMarkdown('### RF-01\n\nO sistema **deve** emitir `boleto`.\n\n- um\n- dois');
    expect(heading && blockText(heading)).toBe('RF-01');
    expect(paragraph && blockText(paragraph)).toBe('O sistema deve emitir boleto.');
    expect(list && blockText(list)).toBe('um; dois');
    const [table] = parseMarkdown('| Peça | Nota |\n|---|---|\n| **API** | ok |');
    expect(table && blockText(table)).toBe('Peça | Nota; API | ok');
    const [quote] = parseMarkdown('> fora\n>\n>> **dentro**');
    expect(quote && blockText(quote)).toBe('fora dentro');
  });
});

describe('reviewMessage', () => {
  const comment = (block: number, excerpt: string, note: string, path = 'requisitos.md'): ReviewComment => ({
    path,
    block,
    excerpt,
    note,
  });

  it('cita cada trecho e põe o pedido embaixo, sem os comentários vazios', () => {
    const text = reviewMessage(
      [comment(0, 'O sistema deve\nemitir o boleto.', 'Inclua o pix.\nE o cartão.'), comment(2, 'RN-01', '  ')],
      label,
    );
    expect(text).toBe(
      'Revisão em requisitos: 1 comentário. Ajuste cada ponto no documento e mantenha o resto como está.\n\n' +
        '1. Sobre "O sistema deve emitir o boleto.":\n   Inclua o pix.\n   E o cartão.',
    );
  });

  it('corta o trecho longo e diz o arquivo quando há mais de um', () => {
    const text = reviewMessage([comment(0, 'a'.repeat(300), 'Encurte.'), comment(1, 'Glossário', 'Falta PIX.', 'glossario.md')], label);
    expect(text).toContain('Revisão nos documentos da etapa: 2 comentários.');
    expect(text).toContain(`1. Sobre "${'a'.repeat(239)}…" (requisitos):`);
    expect(text).toContain('2. Sobre "Glossário" (glossario):\n   Falta PIX.');
  });
});
