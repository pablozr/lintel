import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeAgent, type FakeStep } from '../src/main/modules/workflow/adapters/fake-agent';
import { runRoadmapEval, type RoadmapEvalOptions } from './roadmap';

// Cada teste abre muitos processos; com a máquina ocupada, os 20 s do padrão já não bastaram.
vi.setConfig({ testTimeout: 60_000 });

const MEETING = '2026-01-05-1000';
const REQUIREMENTS = `projeto: Eval
regras:
  - id: RN-01
    texto: Nota com CNPJ inválido é rejeitada.
    criterios: [Uma nota com CNPJ inválido volta ao fornecedor.]
    origem: { reuniao: ${MEETING}, t: "00:05" }
  - id: RN-02
    texto: Nota repetida é rejeitada.
    criterios: [Uma nota repetida volta ao fornecedor.]
    origem: { reuniao: ${MEETING}, t: "00:05" }
`;
const DIAGRAM = `flowchart LR
  api["API"]:::service
  banco["PostgreSQL"]:::db
  api -->|"grava"| banco
`;
const DECISIONS = `decisoes:
  - id: D-01
    titulo: Notas no PostgreSQL
    decisao: As notas ficam no PostgreSQL.
    motivo: A regra precisa do cadastro.
    requisitos: [RN-01, RN-02]
    nos: [banco]
    alternativas: [{ opcao: Arquivo, descartada_porque: Sem transação. }]
    tradeoffs: [Exige backup.]
    fontes: [{ titulo: Manual, url: "https://exemplo.org/manual" }]
componentes:
  - { no: api, papel: Valida, requisitos: [RN-01] }
  - { no: banco, papel: Guarda, requisitos: [] }
chokepoints: []
constituicao: [{ regra: C-01, como: Só PostgreSQL. }]
`;
const ADRS = `modo: rapido
adrs:
  - numero: "0001"
    titulo: Notas no PostgreSQL
    estado: aceita
    data: 2026-12-22
    decisoes: [D-01]
    contexto: As notas precisam de transação.
    decisao: As notas ficam no PostgreSQL.
    alternativas: [{ opcao: Arquivo, porque: Sem transação. }]
    consequencias: [Exige backup.]
`;
const ROADMAP = (requirements: string, check: string) => `projeto: Notas
modo: rapido
resumo: Recebe e confere notas.
regras: []
fases:
  - numero: 1
    nome: Notas conferidas
    depende_de: []
    adrs: ["0001"]
    requisitos: [${requirements}]
    objetivo: O fornecedor sabe se a nota vale.
    entra: [{ id: T-01, tarefa: Conferir o CNPJ., depende_de: [] }]
    fica_fora: [Pagamento da nota.]
    entregaveis: [A conferência.]
    pronto_quando: [{ criterio: Nota inválida volta., verificar: ${check} }]
    notas: []
`;

let dir: string;
let options: RoadmapEvalOptions;

/** O agente falso escreve os dois arquivos a cada rodada, com uma linha que muda: sem mudança, o app não pede correção. */
function agents(roadmap: string) {
  let round = 0;
  const steps = (): FakeStep[] => [
    { type: 'escrever', path: 'adr/adrs.yaml', content: `${ADRS}# rodada ${++round}\n` },
    { type: 'escrever', path: 'roadmap/roadmap.yaml', content: `${roadmap}# rodada ${round}\n` },
    { type: 'fim' },
  ];
  return { claude: new FakeAgent('claude', steps), codex: new FakeAgent('codex', steps), opencode: new FakeAgent('opencode', steps) };
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'lintel-eval-rm-'));
  const caso = join(dir, 'dataset', 'um');
  const architecture = join(dir, 'arquitetura');
  for (const path of [caso, join(architecture, 'requisitos'), join(architecture, 'claude-um-1')]) mkdirSync(path, { recursive: true });
  writeFileSync(join(architecture, 'requisitos', 'um.yaml'), REQUIREMENTS);
  writeFileSync(join(architecture, 'claude-um-1', 'diagrama.mmd'), DIAGRAM);
  writeFileSync(join(architecture, 'claude-um-1', 'decisoes.yaml'), DECISIONS);
  const segmento = { inicioMs: 5000, fimMs: 9000, falante: 'outros', trilha: 'sistema', texto: 'Nota com CNPJ inválido volta.', palavras: [] };
  writeFileSync(join(caso, 'transcricao-ref.json'), JSON.stringify({ versao: 2, modelo: 'ref', falantes: {}, segmentos: [segmento] }));
  options = {
    root: resolve(__dirname, '..'),
    dataset: join(dir, 'dataset'),
    reports: join(dir, 'reports'),
    agents: ['claude'],
    vezes: 1,
    cases: ['um'],
    architecture,
    model: null,
    date: '2026-12-22',
    signal: new AbortController().signal,
  };
});

afterEach(() => rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }));

describe('runRoadmapEval', () => {
  it('aprova o roadmap que entrega tudo e guarda os documentos gerados', async () => {
    const { runs, passed } = await runRoadmapEval(options, agents(ROADMAP('RN-01, RN-02', 'Teste automático.')), () => undefined);
    expect(runs[0]).toMatchObject({
      error: null,
      score: { mode: 'rapido', asked: 'rapido', problems: [], missing: [], requirements: 2, adrs: 1, spoken: 1, phases: 1, unverifiable: [], tasks: 1 },
    });
    expect(passed).toBe(true);
    const saved = join(dir, 'reports', '2026-12-22-roadmap', 'claude-um-1');
    for (const path of ['adr/adrs.yaml', 'adr/README.md', 'roadmap/README.md', 'AGENTS.md']) expect(existsSync(join(saved, path))).toBe(true);
  });

  it('reprova o requisito que nenhuma fase entrega, depois das voltas de correção', async () => {
    const { runs, passed, path } = await runRoadmapEval(options, agents(ROADMAP('RN-01', 'Teste automático.')), () => undefined);
    expect(runs[0]?.score?.missing).toEqual(['RN-02']);
    expect(runs[0]?.score?.rounds).toBeGreaterThan(2);
    expect(passed).toBe(false);
    expect(readFileSync(path, 'utf8')).toContain('- RN-02: em nenhuma fase.');
    expect(readFileSync(path, 'utf8')).toContain('| 50% |');
  });

  it('reprova a fase com critério que não diz como verificar', async () => {
    const { runs, passed } = await runRoadmapEval(options, agents(ROADMAP('RN-01, RN-02', '""')), () => undefined);
    expect(runs[0]?.score?.problems.join()).toContain('verificar');
    expect(passed).toBe(false);
  });

  it('usa os requisitos do agente e recusa o arquivo plano se faltar a pasta dele no formato novo', async () => {
    const folder = join(options.architecture, 'requisitos');
    mkdirSync(join(folder, 'codex'));
    const fake = agents(ROADMAP('RN-01, RN-02', 'Teste automático.'));
    const missing = await runRoadmapEval(options, fake, () => undefined);
    expect(missing.runs[0]?.error).toContain(join('claude', 'um.yaml'));
    mkdirSync(join(folder, 'claude'));
    writeFileSync(join(folder, 'claude', 'um.yaml'), REQUIREMENTS);
    writeFileSync(join(folder, 'um.yaml'), 'inválido');
    const result = await runRoadmapEval(options, fake, () => undefined);
    expect(result.passed).toBe(true);
  });

  it('sem a saída da arquitetura, diz o que falta', async () => {
    const { runs } = await runRoadmapEval({ ...options, vezes: 2 }, agents(ROADMAP('RN-01, RN-02', 'Teste automático.')), () => undefined);
    expect(runs[1]?.error).toContain('Rode antes o eval da arquitetura.');
  });
});
