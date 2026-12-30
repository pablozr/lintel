import { expect, it } from 'vitest';
import { requirementsShown } from './requirements-tab';

const state = { key: 'A/requisitos', viewed: 'requisitos', shown: 'requisitos', loaded: true, hasDocument: true, versions: [] as unknown };

it('a aba existe onde o documento dos requisitos está, e não em documento que não existe', () => {
  expect(requirementsShown(state, null)).toEqual({ key: state.key, versions: state.versions });
  expect(requirementsShown({ ...state, hasDocument: false }, null)).toBeNull();
});

it('ouvir um trecho ou consultar outra etapa não tira a aba; outro projeto não herda a anterior', () => {
  const kept = requirementsShown(state, null);
  expect(requirementsShown({ ...state, shown: 'reunioes', hasDocument: false }, kept)).toBe(kept);
  expect(requirementsShown({ ...state, key: 'B/requisitos', loaded: false, hasDocument: false }, kept)).toBeNull();
  expect(requirementsShown({ ...state, key: 'A/ata', viewed: 'ata', shown: 'ata' }, kept)).toBeNull();
});
