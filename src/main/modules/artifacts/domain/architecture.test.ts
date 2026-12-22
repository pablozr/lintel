import { describe, expect, it } from 'vitest';
import type { ConstitutionRule } from '../../../../shared/contracts';
import { parseDiagram } from '../../../../shared/diagram';
import { checkArchitecture, readArchitecture } from './architecture';
import { constitutionMarkdown, numberRules, readConstitution } from './constitution';
import { readRequirements } from './requirements';

const MMD = `flowchart LR
  web["Painel"]:::client
  api["API"]:::service
  banco["PostgreSQL"]:::db
  web -->|"HTTPS"| api
  api -->|"grava"| banco
  class banco chokepoint`;
const YAML = `
decisoes:
  - id: D-01
    titulo: Dados no PostgreSQL
    decisao: Um banco PostgreSQL guarda tudo.
    motivo: O relatório cruza pedidos e clientes.
    requisitos: [RF-01]
    nos: [banco]
    alternativas: [{ opcao: MongoDB, descartada_porque: Os dados são relacionais. }]
    tradeoffs: [Precisa de migração a cada mudança.]
    fontes: [{ titulo: Docs, url: "https://www.postgresql.org/docs/" }]
componentes:
  - { no: web, papel: Mostra os pedidos., requisitos: [] }
  - { no: api, papel: Aplica as regras., requisitos: [RN-01] }
  - { no: banco, papel: Guarda os pedidos., requisitos: [] }
chokepoints:
  - { no: banco, risco: Se cair, tudo para., mitigacao: Backup diário., decisoes: [D-01] }
constituicao:
  - { regra: C-01, como: Só há PostgreSQL. }
`;
const RULES: ConstitutionRule[] = [{ id: 'C-01', text: 'Só Postgres', forbids: ['MySQL', 'MongoDB'] }];
const REQUIREMENTS = readRequirements('funcionais: [{ id: RF-01, texto: a }]\nregras: [{ id: RN-01, texto: b }]').requirements;

function check(yaml = YAML, mmd = MMD, rules = RULES): string {
  const { architecture, errors } = readArchitecture(yaml);
  if (!architecture) return errors.join('\n');
  return checkArchitecture(architecture, parseDiagram(mmd).diagram, REQUIREMENTS, rules).join('\n');
}

describe('arquitetura', () => {
  it('aceita um conjunto coerente, com a opção proibida só entre as descartadas', () => {
    expect(check()).toBe('');
  });

  it.each([
    ['sem alternativa', YAML.replace(/alternativas: .*/, 'alternativas: []'), 'decisoes[0] (D-01).alternativas: cite ao menos uma alternativa descartada'],
    ['sem a chave fontes', YAML.replace(/ {4}fontes: .*\n/, ''), 'decisoes[0] (D-01).fontes: falta a lista fontes'],
    ['fonte sem URL', YAML.replace('https://www.postgresql.org/docs/', 'docs do Postgres'), 'a url precisa começar'],
    ['sem requisito', YAML.replace('requisitos: [RF-01]', 'requisitos: []'), 'cite ao menos um requisito'],
    ['requisito que não existe', YAML.replace('[RF-01]', '[RF-01, RF-09]'), 'D-01: cita o requisito RF-09, que não existe'],
    ['requisito sem cobertura', YAML.replace('[RN-01]', '[]'), 'RN-01: nenhuma decisão nem componente'],
    ['nó que não existe', YAML.replace('nos: [banco]', 'nos: [cache]'), 'D-01: cita o nó "cache"'],
    ['nó sem papel', YAML.replace(/ {2}- \{ no: web.*\n/, ''), 'O nó "web" não está em componentes'],
    ['regra sem resposta', YAML.replace(/constituicao:\n.*/, 'constituicao: []'), 'C-01: diga em constituicao'],
    ['decisão que fere a regra', YAML.replace('Um banco PostgreSQL', 'Um banco MySQL'), 'D-01: usa MySQL, que a regra C-01 proíbe'],
    ['YAML quebrado', 'decisoes: [', 'não é um YAML válido'],
    ['lista solta', '- a', 'o arquivo precisa ser um mapa'],
  ])('acusa %s', (_name, yaml, message) => {
    expect(check(yaml)).toContain(message);
  });

  it('acusa o diagrama que fere a regra e o chokepoint de um lado só', () => {
    expect(check(YAML, MMD.replace('"PostgreSQL"', '"mongodb"'))).toContain('O nó "banco" usa MongoDB');
    expect(check(YAML, MMD.replace('class banco', 'class api'))).toMatch(/"banco" não está marcado[\s\S]*"api" é chokepoint/);
  });
});

describe('constituição', () => {
  it('vai e volta pelo markdown', () => {
    const rules = numberRules([
      { id: 'C-02', text: ' Só  Postgres ', forbids: ['MySQL', 'MySQL', ''] },
      { id: '', text: 'Hospedar no Brasil', forbids: [] },
      { id: '', text: '  ', forbids: [] },
    ]);
    expect(rules).toEqual([
      { id: 'C-02', text: 'Só Postgres', forbids: ['MySQL'] },
      { id: 'C-03', text: 'Hospedar no Brasil', forbids: [] },
    ]);
    expect(readConstitution(constitutionMarkdown(rules))).toEqual(rules);
  });

  it('lê a que a pessoa escreveu à mão, sem número', () => {
    expect(readConstitution('# Regras\n\n- Só Postgres (proíbe: MySQL)\n* **Sem** nuvem\n')).toEqual([
      { id: 'C-01', text: 'Só Postgres', forbids: ['MySQL'] },
      { id: 'C-02', text: '**Sem** nuvem', forbids: [] },
    ]);
    expect(readConstitution(null)).toEqual([]);
    expect(readConstitution(constitutionMarkdown([]))).toEqual([]);
  });
});
