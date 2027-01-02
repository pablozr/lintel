import type { Block } from '../../../shared/markdown';

/** Quanto do trecho comentado vai na mensagem: o bastante para o agente achar o ponto no arquivo. */
const EXCERPT = 240;

/** Um comentário da revisão em lote: o bloco do documento e o que o usuário pediu nele. */
export interface ReviewComment {
  /** O arquivo da etapa, relativo à pasta dela. */
  path: string;
  /** A posição do bloco no documento mostrado, para marcar o bloco comentado. */
  block: number;
  /** O texto do bloco, como o agente vai procurá-lo no arquivo. */
  excerpt: string;
  note: string;
}

/** O que identifica um comentário: o texto dele muda a cada tecla. */
export function commentKey({ path, block }: Pick<ReviewComment, 'path' | 'block'>): string {
  return `${path}#${block}`;
}

/** O texto corrido de um bloco, sem a marcação. */
export function blockText(block: Block): string {
  switch (block.kind) {
    case 'heading':
    case 'paragraph':
      return block.inline.map((p) => p.text).join('');
    case 'list':
      return block.items.map((item) => item.map((p) => p.text).join('')).join('; ');
    case 'table':
      return [block.header, ...block.rows].map((row) => row.map((cell) => cell.map((p) => p.text).join('')).join(' | ')).join('; ');
    case 'quote':
      return block.blocks.map(blockText).filter(Boolean).join(' ');
    case 'code':
      return block.text;
    case 'rule':
      return '';
  }
}

/** A revisão vira uma mensagem só para o agente da etapa, com cada trecho citado e o pedido embaixo. */
export function reviewMessage(comments: readonly ReviewComment[], label: (path: string) => string): string {
  const pending = comments.filter((c) => c.note.trim());
  const files = [...new Set(pending.map((c) => c.path))];
  const where = files.length === 1 ? `em ${label(files[0] ?? '')}` : 'nos documentos da etapa';
  const items = pending.map((c, i) => {
    const excerpt = c.excerpt.replace(/\s+/g, ' ').trim();
    const cut = excerpt.length > EXCERPT ? `${excerpt.slice(0, EXCERPT - 1)}…` : excerpt;
    const file = files.length > 1 ? ` (${label(c.path)})` : '';
    return `${i + 1}. Sobre "${cut}"${file}:\n   ${c.note.trim().replace(/\n+/g, '\n   ')}`;
  });
  return [
    `Revisão ${where}: ${pending.length === 1 ? '1 comentário' : `${pending.length} comentários`}. Ajuste cada ponto no documento e mantenha o resto como está.`,
    ...items,
  ].join('\n\n');
}
