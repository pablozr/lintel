import { expect, it } from 'vitest';
import type { ArtifactsDeps } from '../ports';
import { listGlossaryTerms } from './list-glossary-terms';

const deps = (source: string | null) =>
  ({ stages: { stage: async () => ({ dir: 'C:/p' }) }, files: { read: async () => source } }) as unknown as ArtifactsDeps;

it('traz os termos do glossário, e nenhum sem requisitos ou com o arquivo quebrado', async () => {
  const source = `
projeto: Loja
funcionais: []
nao_funcionais: []
regras: []
glossario:
  - { termo: Protheus, definicao: O sistema de estoque. }
  - { termo: NF-e, definicao: A nota fiscal eletrônica. }
perguntas: []
`;
  expect(await listGlossaryTerms(deps(source), 'p')).toEqual(['Protheus', 'NF-e']);
  expect(await listGlossaryTerms(deps(null), 'p')).toEqual([]);
  expect(await listGlossaryTerms(deps('glossario: ['), 'p')).toEqual([]);
});
