import type { PdfTemplate } from '../../../shared/contracts';

export type SectionRow = PdfTemplate['sections'][number];

/** As citadas no modelo primeiro, na ordem dele; depois as demais do documento, como aparecem. */
export function sectionRows(sections: SectionRow[], document: string[]): SectionRow[] {
  const cited = sections.map((s) => s.title);
  return [...sections.map((s) => ({ ...s })), ...document.filter((title) => !cited.includes(title)).map((title) => ({ title, name: '', hidden: false }))];
}

/**
 * As seções a gravar. Lista igual à do documento não é gravada: ela fixaria a ordem de hoje, e uma
 * seção que surgisse depois iria para o fim do PDF sem ninguém ter pedido.
 */
export function sectionsToSave(rows: SectionRow[], document: string[]): SectionRow[] {
  const sections = rows.map((row) => ({ ...row, name: row.name.trim() }));
  const untouched = sections.length === document.length && sections.every((s, i) => s.title === document[i] && !s.name && !s.hidden);
  return untouched ? [] : sections;
}
