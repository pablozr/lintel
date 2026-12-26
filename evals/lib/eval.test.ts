import { describe, expect, it } from 'vitest';
import { judgeItems, parseChecklist } from './checklist';
import { readVerdicts } from './judge';
import { reportMarkdown } from './report';
import { ataSourceProblems, requirementsCheck, scoreRun, summarize, type RunScore } from './score';

const CHECKLIST = `
ata:
  obrigatorios:
    - id: A1
      fato: "Decidiram usar fila para validar NF"
      fonte: 12:40
  proibidos:
    - "Qualquer prazo de entrega"
requisitos:
  obrigatorios:
    - id: R1
      fato: "Nota com CNPJ inválido é rejeitada"
      tipo: regra-de-negocio
      fonte: "08:15"
    - id: R2
      fato: "O reembolso cai na conta em até 5 dias"
  perguntas_em_aberto:
    - "Quem aprova o reembolso acima de 5 mil?"
  proibidos:
    - "Integração com SAP"
`;

describe('parseChecklist', () => {
  it('lê as duas etapas, com fonte como texto', () => {
    const checklist = parseChecklist(CHECKLIST);
    expect(checklist.ata?.obrigatorios).toEqual([{ id: 'A1', fato: 'Decidiram usar fila para validar NF', fonte: '12:40', tipo: null }]);
    expect(checklist.requisitos?.perguntas).toEqual(['Quem aprova o reembolso acima de 5 mil?']);
    expect(checklist.requisitos?.obrigatorios[0]?.tipo).toBe('regra-de-negocio');
  });

  it('recusa item sem fato e id repetido', () => {
    expect(() => parseChecklist('ata:\n  obrigatorios:\n    - id: A1\n')).toThrow('ata.obrigatorios[0]: sem fato.');
    expect(() => parseChecklist('ata:\n  obrigatorios:\n    - { id: A1, fato: x }\n    - { id: A1, fato: y }\n')).toThrow('A1 aparece duas vezes');
  });

  it.each(['{}', 'ata: {}', 'requisitos: { obrigatorios: [] }', CHECKLIST.replace('A1', 'X1'), CHECKLIST.replace('R1', 'Q1')])(
    'recusa gabarito vazio ou com colisão de IDs %#', (yaml) => expect(() => parseChecklist(yaml)).toThrow(),
  );

  it('numera proibidos e perguntas; perguntas só nos requisitos', () => {
    const checklist = parseChecklist(CHECKLIST);
    expect(judgeItems('requisitos', checklist.requisitos!).map((i) => `${i.kind}:${i.id}`)).toEqual([
      'obrigatorio:R1',
      'obrigatorio:R2',
      'proibido:X1',
      'pergunta:Q1',
    ]);
    expect(judgeItems('ata', { ...checklist.ata!, perguntas: ['?'] }).map((i) => i.id)).toEqual(['A1', 'X1']);
  });
});

describe('readVerdicts', () => {
  const items = judgeItems('requisitos', parseChecklist(CHECKLIST).requisitos!);
  const doc = '## Regras\n\n### RN-01\n\n**Nota fiscal** com CNPJ inválido é   rejeitada na entrada.\n\n- **PA-01.** Quem aprova o reembolso acima de R$ 5 mil?\n';

  it('aceita trecho com outra caixa, espaços, marcação e reticências', () => {
    const raw = JSON.stringify([
      { id: 'R1', veredito: 'presente', trecho: 'nota fiscal com CNPJ inválido ... rejeitada' },
      { id: 'Q1', veredito: 'Presente', trecho: 'Quem aprova o reembolso acima de R$ 5 mil?' },
      { id: 'X1', veredito: 'ausente', trecho: null },
    ]);
    const judged = readVerdicts(raw, items, doc);
    expect(judged.map((j) => [j.id, j.veredito, j.motivo])).toEqual([
      ['R1', 'presente', null],
      ['R2', 'ausente', 'O juiz não deu nota a este item.'],
      ['X1', 'ausente', null],
      ['Q1', 'presente', null],
    ]);
  });

  it('sem trecho ou com trecho que não está no documento, conta como ausente', () => {
    const raw = 'Pronto.\n```json\n{"itens": [{"id": "R1", "veredito": "presente"}, {"id": "R2", "veredito": "contradito", "trecho": "em até 10 dias úteis"}]}\n```';
    const [r1, r2] = readVerdicts(raw, items, doc);
    expect(r1).toMatchObject({ veredito: 'ausente', motivo: '"presente" sem trecho.' });
    expect(r2).toMatchObject({ veredito: 'ausente', motivo: '"contradito", mas o trecho não está no documento.' });
  });

  it('resposta que não é JSON deixa tudo ausente', () => {
    const judged = readVerdicts('não sei', items, doc);
    expect(judged.map((j) => j.veredito)).toEqual(['ausente', 'ausente', 'ausente', 'ausente']);
  });

  it.each([1, 4, 5, 40, 41])('confere a extensão de %i palavras', (count) => {
    const trecho = Array(count).fill('a').join(' ');
    const [item] = readVerdicts(JSON.stringify([{ id: 'R1', veredito: 'presente', trecho }]), items, trecho);
    expect(item?.veredito).toBe(count >= 5 && count <= 40 ? 'presente' : 'ausente');
  });

  it.each([[], [{ veredito: 'presente', trecho: 'a' }], [{ veredito: 'talvez' }], [{ veredito: 'ausente' }, { veredito: 'ausente' }]])(
    'não aprova proibido com resposta inválida %#', (...answers) => {
      const raw = JSON.stringify(answers.map((answer) => ({ id: 'X1', ...answer })));
      expect(() => scoreRun(readVerdicts(raw, items, doc), { sourceProblems: [], format: null })).toThrow('proibido X1');
    },
  );

  it('não aprova uma rodada incompleta', () => {
    expect(summarize([{ cobertura: 1, perguntas: null, formato: null, invencoes: 0, falhas: [] }], 2).passa).toBe(false);
  });
});

describe('scoreRun e summarize', () => {
  const items = judgeItems('requisitos', parseChecklist(CHECKLIST).requisitos!);
  const doc = 'Nota com CNPJ inválido é rejeitada. Integração com SAP via fila.';
  const judged = readVerdicts(
    JSON.stringify([
      { id: 'R1', veredito: 'presente', trecho: 'Nota com CNPJ inválido é rejeitada' },
      { id: 'X1', veredito: 'presente', trecho: 'Integração com SAP via fila' },
    ]),
    items,
    doc,
  );

  it('conta cobertura, invenção (proibido e fonte), perguntas e formato', () => {
    const score = scoreRun(judged, { sourceProblems: ['RF-02: Origem em 01:00, que não é o começo de nenhuma fala.'], format: { items: 4, badItems: 1 } });
    expect(score).toMatchObject({ cobertura: 0.5, invencoes: 2, perguntas: 0, formato: 0.75 });
    expect(score.falhas.map((f) => `${f.kind}:${f.id}`)).toEqual(['obrigatorio:R2', 'proibido:X1', 'pergunta:Q1', 'fonte:–']);
  });

  it('média e pior; passa só com a média nos limites e invenção zero em todas', () => {
    const run = (cobertura: number, invencoes: number): RunScore => ({ cobertura, invencoes, perguntas: 1, formato: 1, falhas: [] });
    const good = summarize([run(1, 0), run(0.9, 0), run(0.8, 0)]);
    expect(good.cobertura).toEqual({ media: 0.9, pior: 0.8 });
    expect(good.passa).toBe(true);
    expect(summarize([run(1, 0), run(1, 1)]).passa).toBe(false);
    expect(summarize([run(0.8, 0)]).passa).toBe(false);
    expect(summarize([]).passa).toBe(false);
  });
});

describe('checagens determinísticas', () => {
  it('ata: tempo citado que não começa uma fala é fonte inválida', () => {
    expect(ataSourceProblems('- **D1.** Fila. Ana `00:05`\n- **D2.** Prazo. `01:00` e `00:05`', new Set(['00:05']))).toEqual([
      '`01:00` não é o começo de nenhuma fala da transcrição.',
    ]);
  });

  it('conta o ID inválido uma vez e não atribui o problema a outro item', () => {
    const yaml = 'funcionais: [{ id: XX-01 }, { id: RF-01 }, {}]';
    expect(requirementsCheck(yaml, ['XX-01: ID fora do padrão.', 'XX-01: Sem texto.', 'Sem ID.']).format).toEqual({ items: 3, badItems: 2 });
  });

  it('requisitos: problemas de origem são invenção e qualquer problema tira o item do formato', () => {
    const yaml = 'funcionais:\n  - id: RF-01\n  - id: RF-02\nregras:\n  - id: RN-01\nperguntas:\n  - id: PA-01\n';
    const check = requirementsCheck(yaml, [
      'RF-01: Sem critério de aceite.',
      'RF-01: Origem em 09:99, que não é o começo de nenhuma fala da reunião x.',
      'PA-01: Pergunta cita RF-09, que não existe.',
    ]);
    expect(check.sourceProblems).toHaveLength(1);
    expect(check.format).toEqual({ items: 3, badItems: 1 });
    expect(requirementsCheck(null, ['O requisitos.yaml não é um YAML válido']).format).toEqual({ items: 0, badItems: 0 });
  });
});

describe('reportMarkdown', () => {
  it('traz a tabela, as falhas com trecho e as notas do juiz', () => {
    const items = judgeItems('ata', parseChecklist(CHECKLIST).ata!);
    const judged = readVerdicts('[{"id":"X1","veredito":"ausente"}]', items, '');
    const score = scoreRun(judged, { sourceProblems: [], format: null });
    const report = reportMarkdown({
      date: '2026-12-18',
      stage: 'ata',
      agents: ['claude'],
      model: null,
      judgeModel: null,
      vezes: 2,
      cases: [
        {
          agente: 'claude',
          juiz: 'codex',
          caso: 'online-2p',
          runs: [
            { n: 1, score, judged, erro: null, segundos: 42 },
            { n: 2, score: null, judged: [], erro: 'O agente não escreveu ata/x.md.', segundos: 3 },
          ],
          summary: summarize([score]),
          notas: [],
        },
      ],
    });
    expect(report).toContain('| Agente | Juiz | Caso | Execuções | Cobertura | Invenção | Passa |');
    expect(report).toContain('| claude | codex | online-2p | 1 de 2 | 0% · 0% | 0 · 0 | **não** |');
    expect(report).toContain('- **A1** (obrigatório, ausente): Decidiram usar fila para validar NF. O juiz não deu nota a este item.');
    expect(report).toContain('- Erro: O agente não escreveu ata/x.md.');
    expect(report).toContain('<details><summary>claude · online-2p, execução 1 (42 s)</summary>');
  });
});
