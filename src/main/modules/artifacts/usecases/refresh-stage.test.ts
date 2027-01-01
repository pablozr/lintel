import { expect, it } from 'vitest';
import type { ArtifactsDeps } from '../ports';
import { loadArchitecture } from './load-architecture';
import { refreshStage } from './refresh-stage';

const decision = (framed: boolean) => `decisoes:
  - id: D-01
    titulo: Dados no PostgreSQL
    decisao: Um banco guarda tudo.
    motivo: O relatório cruza pedidos e clientes.
    requisitos: [RF-01]
    nos: [banco]
${framed ? '    pergunta: Onde ficam os pedidos?\n    escolhida: { opcao: PostgreSQL, ganha_se: a, perde_se: b }\n    mudaria_se: c\n' : ''}    alternativas: [{ opcao: Arquivo, descartada_porque: Sem transação.${framed ? ', ganha_se: a, perde_se: b' : ''} }]
    tradeoffs: [Exige backup.]
    fontes: [{ titulo: Docs, url: "https://www.postgresql.org/docs/" }]
componentes: [{ no: banco, papel: Guarda., requisitos: [RF-01] }]
chokepoints: []
`;

function project(framed: boolean): Pick<ArtifactsDeps, 'files'> {
  const disk: Record<string, string> = {
    'requisitos/requisitos.yaml': 'funcionais: [{ id: RF-01, texto: a }]',
    'arquitetura/diagrama.mmd': 'flowchart LR\n  banco["PostgreSQL"]:::db\n',
    'arquitetura/decisoes.yaml': decision(framed),
    'arquitetura/arquitetura.md': '# Arquitetura\n',
  };
  return { files: { read: async (_dir: string, path: string) => disk[path] ?? null } as unknown as ArtifactsDeps['files'] };
}
const CHANGED = ['arquitetura/decisoes.yaml'];

it('a arquitetura que o agente acabou de escrever precisa da ordem neutra', async () => {
  const { problems } = await refreshStage(project(false), 'arquitetura', 'C:/p', 'arquiteto', CHANGED);
  expect(problems).toEqual([expect.stringMatching(/^decisoes\.yaml: .*pergunta.*mudaria_se/)]);
  expect((await refreshStage(project(true), 'arquitetura', 'C:/p', 'arquiteto', CHANGED)).problems).toEqual([]);
});

it('a antiga não vira problema ao ser lida nem quando a execução não a tocou', async () => {
  expect((await loadArchitecture(project(false), 'C:/p')).problems).toEqual([]);
  expect((await refreshStage(project(false), 'arquitetura', 'C:/p', 'arquiteto', [])).problems).toEqual([]);
  expect((await refreshStage(project(false), 'arquitetura', 'C:/p', 'estado-atual', ['atual/diagrama.mmd'])).problems).toEqual([]);
});
