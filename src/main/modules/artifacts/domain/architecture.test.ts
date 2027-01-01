import { readFileSync } from 'node:fs';
import { join } from 'node:path';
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

const FRAMED = YAML.replace('    titulo:', '    pergunta: Onde ficam os pedidos e os clientes?\n    titulo:')
  .replace('    alternativas: [{ opcao: MongoDB, descartada_porque: Os dados são relacionais. }]', `    escolhida: { opcao: PostgreSQL, ganha_se: O relatório cruza os dois., perde_se: Cada pedido tem campos próprios. }
    alternativas:
      - { opcao: MongoDB, descartada_porque: Os dados são relacionais., ganha_se: Cada pedido tem campos próprios., perde_se: O relatório cruza os dois. }
      - { opcao: arquivo de texto, descartada_porque: Não tem transação., ganha_se: Uma pessoa usa., perde_se: Duas gravam juntas. }
    mudaria_se: Se o relatório da RF-01 deixar de cruzar clientes, o MongoDB passa a servir.`);
const framingOf = (yaml: string) => readArchitecture(yaml).architecture?.decisions[0]?.framing;

describe('decisão em ordem neutra', () => {
  it('traz a pergunta, as opções com os dois lados e o que mudaria a escolha', () => {
    expect(check(FRAMED)).toBe('');
    expect(framingOf(FRAMED)).toEqual({
      question: 'Onde ficam os pedidos e os clientes?',
      options: [
        { option: 'arquivo de texto', wins: 'Uma pessoa usa.', loses: 'Duas gravam juntas.' },
        { option: 'MongoDB', wins: 'Cada pedido tem campos próprios.', loses: 'O relatório cruza os dois.' },
        { option: 'PostgreSQL', wins: 'O relatório cruza os dois.', loses: 'Cada pedido tem campos próprios.' },
      ],
      chosen: 'PostgreSQL',
      changesIf: 'Se o relatório da RF-01 deixar de cruzar clientes, o MongoDB passa a servir.',
    });
  });

  it('a ordem das opções não depende de qual foi escolhida', () => {
    const swapped = FRAMED.replace('opcao: PostgreSQL', 'opcao: TROCA').replace('opcao: MongoDB', 'opcao: PostgreSQL').replace('opcao: TROCA', 'opcao: MongoDB');
    const names = (yaml: string) => framingOf(yaml)?.options.map((o) => o.option);
    expect(framingOf(swapped)?.chosen).toBe('MongoDB');
    expect(names(swapped)).toEqual(names(FRAMED));
  });

  it('aceita opções parecidas, com símbolo ou versão, e a pergunta que cita os dois lados', () => {
    const near = FRAMED.replace('opcao: PostgreSQL', 'opcao: C').replace('opcao: MongoDB', 'opcao: C++').replace('opcao: arquivo de texto', 'opcao: C 10').replace(/pergunta: .*/, 'pergunta: C ou C++?');
    expect(check(near)).toBe('');
    expect(framingOf(near)?.options.map((o) => o.option)).toEqual(['C', 'C 10', 'C++']);
  });

  it('a arquitetura antiga, sem os campos, continua válida', () => {
    expect(check()).toBe('');
    expect(framingOf(YAML)).toBeNull();
  });

  it.each([
    ['pergunta vazia', FRAMED.replace(/pergunta: .*/, 'pergunta: ""'), 'decisoes[0] (D-01).pergunta: falta pergunta'],
    ['pergunta que não pergunta', FRAMED.replace('clientes?', 'clientes.'), 'decisoes[0] (D-01).pergunta: termine com'],
    ['pergunta que entrega a escolha', FRAMED.replace(/pergunta: .*/, 'pergunta: Por que usar postgresql?'), 'decisoes[0] (D-01).pergunta: cita só a opção escolhida'],
    ['decisão sem mudaria_se', FRAMED.replace(/ {4}mudaria_se: .*\n/, ''), 'decisoes[0] (D-01).mudaria_se: falta mudaria_se'],
    ['decisão sem escolhida', FRAMED.replace(/ {4}escolhida: .*\n/, ''), 'decisoes[0] (D-01).escolhida: falta escolhida'],
    ['escolhida que é um texto', FRAMED.replace(/escolhida: .*/, 'escolhida: PostgreSQL'), 'decisoes[0] (D-01).escolhida: '],
    ['escolhida sem perde_se', FRAMED.replace(', perde_se: Cada pedido tem campos próprios. }', ' }'), 'decisoes[0] (D-01).escolhida.perde_se: falta perde_se'],
    ['alternativa sem ganha_se', FRAMED.replace(' ganha_se: Uma pessoa usa.,', ''), 'alternativas[1].ganha_se: falta ganha_se'],
    ['pergunta sem valor', FRAMED.replace(/pergunta: .*/, 'pergunta:'), 'decisoes[0] (D-01).pergunta: falta pergunta'],
    ['escolhida sem valor', FRAMED.replace(/escolhida: .*/, 'escolhida:'), 'decisoes[0] (D-01).escolhida: precisa ter opcao'],
    ['só mudaria_se na decisão antiga', YAML.replace('    titulo:', '    mudaria_se: Se a RF-01 sair.\n    titulo:'), 'decisoes[0] (D-01).pergunta: falta pergunta'],
    ['alternativas que não são lista', FRAMED.replace(/alternativas:\n(.*\n){2}/, 'alternativas: nenhuma\n'), 'decisoes[0] (D-01).alternativas: falta a lista'],
    ['opção repetida só com outro acento e espaço', FRAMED.replace('opcao: arquivo de texto', 'opcao: " PóstgreSQL "'), 'aparece duas vezes'],
    ['opção repetida', FRAMED.replace('opcao: arquivo de texto', 'opcao: postgresql'), 'decisoes[0] (D-01).alternativas: a opção "postgresql" aparece duas vezes'],
    ['escolhida que fere a regra', FRAMED.replace('opcao: PostgreSQL', 'opcao: MySQL'), 'D-01: usa MySQL, que a regra C-01 proíbe'],
  ])('acusa %s', (_name, yaml, message) => {
    expect(yaml).not.toBe(FRAMED);
    expect(check(yaml)).toContain(message);
  });

  it('o exemplo da skill arquiteto traz a ordem neutra e passa no leitor do app', () => {
    const skill = readFileSync(join(__dirname, '../../workflow/skills/arquiteto/SKILL.md'), 'utf8').replaceAll('\r\n', '\n');
    const { architecture, errors } = readArchitecture(/```yaml\n([\s\S]*?)```/.exec(skill)![1]!);
    expect(errors).toEqual([]);
    expect(architecture?.decisions.every((d) => d.framing)).toBe(true);
  });

  it('acusa a decisão que ficou no formato antigo ao lado de uma nova', () => {
    const old = YAML.slice(YAML.indexOf('  - id: D-01'), YAML.indexOf('componentes:')).replace('D-01', 'D-02');
    expect(check(FRAMED.replace('componentes:', `${old}componentes:`))).toBe('D-02: falta pergunta, escolhida, ganha_se, perde_se e mudaria_se, que as outras decisões já têm.');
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
