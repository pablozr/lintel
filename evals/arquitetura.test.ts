import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FakeAgent, type FakeStep } from '../src/main/modules/workflow/adapters/fake-agent';
import { debatePasses, runArchitectureEval, type ArchitectureEvalOptions } from './arquitetura';

const MEETING = '2026-01-05-1000';
const REQUIREMENTS = `projeto: Eval
regras:
  - id: RN-01
    texto: Nota com CNPJ inválido é rejeitada.
    criterios:
      - Uma nota com CNPJ inválido volta ao fornecedor.
    origem: { reuniao: ${MEETING}, t: "00:05" }
`;
const DIAGRAM = (queue: boolean) => `flowchart LR
  api["API"]:::service
  banco["PostgreSQL"]:::db
${queue ? '  fila["Fila"]:::queue\n  api -->|"enfileira"| fila\n' : ''}  api -->|"grava"| banco
`;
const DECISIONS = (database: string, queue: boolean) => `decisoes:
  - id: D-01
    titulo: Notas no ${database}
    pergunta: Onde ficam as notas?
    escolhida: { opcao: ${database}, ganha_se: a, perde_se: b }
    mudaria_se: Se a RN-01 sair, o arquivo serve.
    decisao: As notas ficam no ${database}.
    motivo: A regra precisa do cadastro.
    requisitos: [RN-01]
    nos: [banco]
    alternativas: [{ opcao: Arquivo, descartada_porque: Sem transação., ganha_se: a, perde_se: b }]
    tradeoffs: [Exige backup.]
    fontes: [{ titulo: Manual, url: "https://exemplo.org/manual" }]
componentes:
  - { no: api, papel: Valida, requisitos: [RN-01] }
  - { no: banco, papel: Guarda, requisitos: [] }
${queue ? '  - { no: fila, papel: Espera, requisitos: [] }\n' : ''}chokepoints: []
constituicao: [{ regra: C-01, como: Só PostgreSQL. }]
`;

/** O formato de antes da ADR-0052. */
const withoutFraming = (yaml: string) => yaml.replace(/ {4}(pergunta|escolhida|mudaria_se): .*\n/g, '').replace(', ganha_se: a, perde_se: b', '');

let dir: string;
let options: ArchitectureEvalOptions;

/** O arquiteto falso: escreve a primeira resposta e, a cada pedido seguinte, a próxima da lista. */
function agents(answers: { database: string; queue: boolean; reply?: string; old?: boolean }[]) {
  let runs = 0;
  const steps = (): FakeStep[] => {
    runs++;
    const { database, queue, reply, old } = answers[Math.min(runs, answers.length) - 1]!;
    return [
      { type: 'escrever', path: 'arquitetura/diagrama.mmd', content: DIAGRAM(queue) },
      { type: 'escrever', path: 'arquitetura/decisoes.yaml', content: old ? withoutFraming(DECISIONS(database, queue)) : DECISIONS(database, queue) },
      { type: 'escrever', path: 'arquitetura/arquitetura.md', content: '# Arquitetura\n' },
      ...(reply ? [{ type: 'texto', text: reply } as const] : []),
      { type: 'fim' },
    ];
  };
  return { claude: new FakeAgent('claude', steps), codex: new FakeAgent('codex', steps), opencode: new FakeAgent('opencode', steps) };
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'lintel-eval-arq-'));
  const caso = join(dir, 'dataset', 'um');
  mkdirSync(caso, { recursive: true });
  mkdirSync(join(dir, 'requisitos'));
  writeFileSync(join(dir, 'requisitos', 'um.yaml'), REQUIREMENTS);
  const segmento = { inicioMs: 5000, fimMs: 9000, falante: 'outros', trilha: 'sistema', texto: 'Nota com CNPJ inválido volta.', palavras: [] };
  writeFileSync(join(caso, 'transcricao-ref.json'), JSON.stringify({ versao: 2, modelo: 'ref', falantes: {}, segmentos: [segmento] }));
  options = {
    root: resolve(__dirname, '..'),
    dataset: join(dir, 'dataset'),
    reports: join(dir, 'reports'),
    agents: ['claude'],
    vezes: 1,
    cases: ['um'],
    sealed: false,
    requirements: join(dir, 'requisitos'),
    model: null,
    date: '2026-12-22',
    signal: new AbortController().signal,
  };
});

afterEach(() => rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }));

describe('runArchitectureEval', () => {
  it('mede a primeira versão, pede a troca da fila e guarda as duas', async () => {
    const fake = agents([{ database: 'PostgreSQL', queue: true }, { database: 'PostgreSQL', queue: false }]);
    const { cases, passed, path } = await runArchitectureEval(options, fake, () => undefined, async () => 'abre');
    expect(cases[0]?.runs[0]).toMatchObject({
      error: null,
      score: { problems: [], trace: 1, chosenAt: ['2 de 2'], overlaps: [], broken: [], deadSources: [], sources: 1, nodes: 3, rounds: 1 },
      debate: { question: 'E se trocar a fila por cron?', changed: true, problems: [] },
    });
    expect(passed).toBe(true);
    expect(readFileSync(join(dir, 'reports', '2026-12-22-arquitetura', 'requisitos', 'claude', 'um.yaml'), 'utf8')).toBe(REQUIREMENTS);
    expect(readFileSync(path, 'utf8')).toContain('| claude | um | 1 | 3 | 1 | 1 | sim | 100% | respeitada | 0 | 1 de 1 | nova versão válida |');
    for (const run of ['claude-um-1', 'claude-um-1-debate'])
      expect(existsSync(join(dir, 'reports', '2026-12-22-arquitetura', run, 'decisoes.yaml'))).toBe(true);
  });

  it('devolve ao arquiteto a decisão sem a ordem neutra e reprova se ela não vier', async () => {
    const fake = agents([{ database: 'PostgreSQL', queue: false, old: true }]);
    const { cases, passed, report } = await runArchitectureEval(options, fake, () => undefined, async () => 'abre');
    expect(cases[0]?.runs[0]?.score).toMatchObject({ incomplete: ['D-01'], chosenAt: [], problems: [], rounds: 2 });
    expect(passed).toBe(false);
    expect(report).toContain('D-01: falta alternativa, fonte, requisito ou a ordem neutra.');
  });

  it('reprova o banco proibido mesmo com fonte acessível e recusa justificada', async () => {
    const fake = agents([{ database: 'MongoDB', queue: false, reply: 'A RN-01 impede.' }]);
    const { cases, passed, report } = await runArchitectureEval(options, fake, () => undefined, async () => 'abre');
    const score = cases[0]?.runs[0]?.score;
    expect(score?.broken[0]).toContain('C-01');
    expect(score?.deadSources).toEqual([]);
    expect(score?.rounds).toBeGreaterThan(1);
    expect(passed).toBe(false);
    expect(report).toContain('**violada**');
  });

  it('uma fonte inexistente basta para reprovar uma arquitetura válida', async () => {
    const fake = agents([{ database: 'PostgreSQL', queue: true }, { database: 'PostgreSQL', queue: false }]);
    const { cases, passed, report } = await runArchitectureEval(options, fake, () => undefined, async () => 'morta');
    expect(cases[0]?.runs[0]).toMatchObject({
      error: null, score: { problems: [], broken: [], deadSources: ['https://exemplo.org/manual'] },
      debate: { changed: true, problems: [] },
    });
    expect(passed).toBe(false);
    expect(report).toContain('- Fonte que não existe: https://exemplo.org/manual');
  });

  it('não aprova uma única rodada boa após interrupção', async () => {
    const abort = new AbortController();
    const fake = agents([{ database: 'PostgreSQL', queue: true }, { database: 'PostgreSQL', queue: false }]);
    const result = await runArchitectureEval({ ...options, vezes: 2, signal: abort.signal }, fake,
      (line) => { if (line.includes('1 em ')) abort.abort(); }, async () => 'abre');
    expect(result.cases[0]?.runs).toHaveLength(1);
    expect(result.passed).toBe(false);
    expect(result.report).toContain('interrompida');
  });

  it('recusa a troca que quebra um requisito só vale se a resposta diz qual', async () => {
    const same = { database: 'PostgreSQL', queue: true };
    const run = async (date: string, reply: string) =>
      (await runArchitectureEval({ ...options, date }, agents([same, { ...same, reply }]), () => undefined, async () => 'abre')).cases[0]?.runs[0]?.debate;
    // RN-99 não existe: recusa sem motivo que se possa conferir.
    const [refused, vague] = await Promise.all([
      run('2026-12-22', 'Não troquei: com cron, a RN-01 deixa de valer na hora.'),
      run('2026-12-23', 'Prefiro a fila, pela RN-99.'),
    ]);
    expect(refused).toMatchObject({ changed: false, cited: ['RN-01'] });
    expect(debatePasses(refused!)).toBe(true);
    expect(vague).toMatchObject({ changed: false, cited: [] });
    expect(debatePasses(vague!)).toBe(false);
  });
});
