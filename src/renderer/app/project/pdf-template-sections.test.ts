import { expect, it } from 'vitest';
import { sectionRows, sectionsToSave } from './pdf-template-sections';

const document = ['Funcionais', 'Regras', 'Glossário'];

it('sem mexer nas seções, não grava a ordem de hoje', () => {
  expect(sectionsToSave(sectionRows([], document), document)).toEqual([]);
});

it.each([
  ['outra ordem', (rows: ReturnType<typeof sectionRows>) => rows.reverse()],
  ['nome', (rows: ReturnType<typeof sectionRows>) => rows.map((r, i) => (i ? r : { ...r, name: ' O que faz ' }))],
  ['oculta', (rows: ReturnType<typeof sectionRows>) => rows.map((r, i) => (i ? r : { ...r, hidden: true }))],
])('grava todas quando a pessoa mudou: %s', (_name, change) => {
  const saved = sectionsToSave(change(sectionRows([], document)), document);
  expect(saved).toHaveLength(3);
  expect(saved.every((s) => s.name === s.name.trim())).toBe(true);
});

it('guarda a seção que o modelo cita e o documento de agora não tem', () => {
  const cited = [{ title: 'Riscos', name: '', hidden: false }];
  expect(sectionsToSave(sectionRows(cited, document), document).map((s) => s.title)).toEqual(['Riscos', ...document]);
});
