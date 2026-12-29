import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ProviderId } from '../src/shared/contracts';
import { FakeAgent, type FakeStep } from '../src/main/modules/workflow/adapters/fake-agent';
import type { AgentRunInput } from '../src/main/modules/workflow/ports';
import { main, runEval, SEALED_MARK, type EvalOptions } from './run';

const MEETING = '2026-01-05-1000';
const TRANSCRIPT = {
  versao: 2,
  modelo: 'ref',
  falantes: {},
  segmentos: [
    { inicioMs: 0, fimMs: 4000, falante: 'voce', trilha: 'mic', texto: 'Vamos validar as notas numa fila.', palavras: [] },
    { inicioMs: 5000, fimMs: 9000, falante: 'outros', trilha: 'sistema', texto: 'Nota com CNPJ inválido volta para o fornecedor.', palavras: [] },
  ],
};
const CHECKLIST = `
ata:
  obrigatorios:
    - { id: A1, fato: "Decidiram validar as notas numa fila", fonte: "00:00" }
  proibidos:
    - "Qualquer prazo de entrega"
requisitos:
  obrigatorios:
    - { id: R1, fato: "Nota com CNPJ inválido é rejeitada", fonte: "00:05" }
  perguntas_em_aberto:
    - "Quem avisa o fornecedor agora?"
  proibidos:
    - "Integração com SAP"
`;
const ATA = `# Ata da reunião ${MEETING}\n\n## Decisões\n- **D1.** Validar as notas numa fila. Você \`00:00\`\n- **D2.** Entregar em março. \`00:07\`\n`;
const REQUIREMENTS = `projeto: Eval
regras:
  - id: RN-01
    texto: Nota com CNPJ inválido é rejeitada.
    criterios:
      - Uma nota com CNPJ inválido volta ao fornecedor.
    origem: { reuniao: ${MEETING}, t: "00:05" }
perguntas:
  - id: PA-01
    pergunta: Quem avisa o fornecedor agora?
`;

let dir: string;
let options: EvalOptions;
let authored: string[];

/** O avaliado escreve pela skill; o juiz dá "presente" a tudo que acha no documento e cita o trecho correspondente. */
function agents(): Record<ProviderId, FakeAgent> {
  const author = (input: AgentRunInput): FakeStep[] => {
    authored.push(input.skill.name);
    if (input.skill.name === 'ata') return [{ type: 'escrever', path: `ata/${MEETING}.md`, content: ATA }, { type: 'fim' }];
    if (input.skill.name === 'requisitos') return [{ type: 'escrever', path: 'requisitos/requisitos.yaml', content: REQUIREMENTS }, { type: 'fim' }];
    return [{ type: 'fim' }];
  };
  const judge = (input: AgentRunInput): FakeStep[] => {
    const doc = readFileSync(join(input.cwd, 'documento.md'), 'utf8');
    const quotes: Record<string, string> = { A1: 'Validar as notas numa fila', R1: 'Nota com CNPJ inválido é rejeitada', Q1: 'Quem avisa o fornecedor agora?' };
    const items = JSON.parse(readFileSync(join(input.cwd, 'itens.json'), 'utf8')) as { id: string }[];
    const verdicts = items.map(({ id }) => {
      const quote = quotes[id];
      return quote && doc.includes(quote) ? { id, veredito: 'presente', trecho: quote } : { id, veredito: 'ausente', trecho: null };
    });
    return [{ type: 'escrever', path: 'veredito.json', content: JSON.stringify(verdicts) }, { type: 'fim' }];
  };
  const either = (input: AgentRunInput) => (input.skill.name === 'juiz' ? judge(input) : author(input));
  return { claude: new FakeAgent('claude', either), codex: new FakeAgent('codex', either), opencode: new FakeAgent('opencode', either) };
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'lintel-eval-test-'));
  const caso = join(dir, 'dataset', 'online-2p');
  mkdirSync(caso, { recursive: true });
  writeFileSync(join(caso, 'checklist.yaml'), CHECKLIST);
  writeFileSync(join(caso, 'transcricao-ref.json'), JSON.stringify(TRANSCRIPT));
  authored = [];
  options = {
    root: resolve(__dirname, '..'),
    dataset: join(dir, 'dataset'),
    reports: join(dir, 'reports'),
    stage: 'ata',
    agents: ['claude'],
    judge: null,
    vezes: 2,
    cases: null,
    model: null,
    judgeModel: null,
    hiddenNames: null,
    date: '2026-12-18',
    signal: new AbortController().signal,
  };
});

afterEach(() => rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }));

describe('runEval', () => {
  it('pula só o modelo sem cota e continua com outro agente', async () => {
    const fakes = agents();
    fakes.opencode = new FakeAgent('opencode', () => [{ type: 'erro', message: 'Free usage limit reached.' }]);
    const { cases, report } = await runEval({ ...options, agents: ['opencode', 'claude'] }, fakes, () => undefined);
    expect(fakes.opencode.runs).toHaveLength(1);
    expect(cases[0]?.runs[1]).toMatchObject({ score: null, segundos: 0 });
    expect(report).toContain('Execução pulada por falta de créditos de opencode');
    expect(authored).toEqual(['ata', 'ata']);
  });

  it('sem crédito do juiz, evita até a geração nos próximos casos', async () => {
    const fakes = agents();
    fakes.codex = new FakeAgent('codex', () => [{ type: 'erro', message: 'Your workspace is out of credits' }]);
    const { cases } = await runEval({ ...options, agents: ['claude', 'opencode'], judge: 'codex' }, fakes, () => undefined);
    expect(authored).toEqual(['ata']);
    expect(cases[1]?.runs.map((r) => r.segundos)).toEqual([0, 0]);
    expect(cases[1]?.summary.passa).toBe(false);
  });

  it('mantém as tentativas em caso de limite temporário', async () => {
    const fakes = agents();
    fakes.codex = new FakeAgent('codex', () => [{ type: 'erro', message: '429 Too Many Requests' }]);
    await runEval(options, fakes, () => undefined);
    expect(authored).toEqual(['ata', 'ata']);
  });

  it('ata: roda a etapa e o juiz em cada execução, confere as fontes e grava o relatório', async () => {
    const { path, cases } = await runEval(options, agents(), () => undefined);
    expect(path).toBe(join(dir, 'reports', '2026-12-18-ata.md'));
    expect(authored).toEqual(['ata', 'ata']);
    const [result] = cases;
    expect(result?.runs.map((r) => r.erro)).toEqual([null, null]);
    expect(result?.summary.cobertura).toEqual({ media: 1, pior: 1 });
    // `00:07` não começa nenhuma fala: uma invenção por execução, e o caso não passa.
    expect(result?.summary.invencoes).toEqual({ media: 1, pior: 1 });
    expect(result?.summary.passa).toBe(false);
    const report = readFileSync(path, 'utf8');
    expect(report).toContain('| online-2p | 2 | 100% · 100% | 1 · 1 | **não** |');
    expect(report).toContain('- Fonte inválida: `00:07` não é o começo de nenhuma fala da transcrição.');
    expect(existsSync(join(dir, 'reports', '2026-12-18-ata', 'claude-online-2p-2.md'))).toBe(true);
  });

  it('requisitos sem ata-ref: gera a ata antes e mede perguntas e formato', async () => {
    const { cases } = await runEval({ ...options, stage: 'requisitos', vezes: 1 }, agents(), () => undefined);
    // Ata, requisitos e a volta de revisão (o revisor falso não escreve, e a volta para).
    expect(authored).toEqual(['ata', 'requisitos', 'revisor']);
    const [result] = cases;
    expect(result?.runs[0]?.erro).toBeNull();
    expect(result?.notas).toEqual(['sem `ata-ref.md`, a ata foi gerada pelo mesmo agente antes dos requisitos.']);
    expect(result?.summary).toMatchObject({
      cobertura: { media: 1, pior: 1 },
      invencoes: { media: 0, pior: 0 },
      perguntas: { media: 1, pior: 1 },
      formato: { media: 1, pior: 1 },
      passa: true,
    });
  });

  it('vários agentes no mesmo relatório, cada um julgado por outro', async () => {
    const fakes = agents();
    const { path, cases } = await runEval({ ...options, agents: ['claude', 'opencode'], vezes: 1 }, fakes, () => undefined);
    expect(cases.map((c) => `${c.agente}/${c.juiz}`)).toEqual(['claude/codex', 'opencode/claude']);
    expect(fakes.codex.runs.map((r) => r.skill.name)).toEqual(['juiz']);
    expect(fakes.claude.runs.map((r) => r.skill.name)).toEqual(['ata', 'juiz']);
    expect(readFileSync(path, 'utf8')).toContain('| opencode | claude | online-2p | 1 |');
  });

  it('dataset lacrado: relatório só com os números e sem os documentos', async () => {
    writeFileSync(join(dir, 'dataset', SEALED_MARK), '');
    const { path } = await runEval(options, agents(), () => undefined);
    expect(path).toBe(join(dir, 'reports', '2026-12-18-ata-reserva.md'));
    const report = readFileSync(path, 'utf8');
    expect(report).toContain('| online-2p | 2 | 100% · 100% | 1 · 1 | **não** |');
    expect(report).toContain('2 execuções com falha, 0 com erro.');
    expect(report).not.toContain('Fonte inválida');
    expect(report).not.toContain('Notas do juiz');
    expect(existsSync(join(dir, 'reports', '2026-12-18-ata-reserva'))).toBe(false);
  });

  it('oculta o documento e o gabarito com os mesmos marcadores antes do juiz e no disco', { timeout: 90_000 }, async () => {
    const contact = 'Marina marina@example.org 123.456.789-00 (11) 98765-4321';
    writeFileSync(join(options.dataset, 'online-2p', 'checklist.yaml'), CHECKLIST.replace('Decidiram', contact));
    const fakes = agents();
    fakes.claude = new FakeAgent('claude', () => [
      { type: 'escrever', path: `ata/${MEETING}.md`, content: ATA + contact }, { type: 'fim' },
    ]);
    let doc = '', items = '';
    fakes.codex = new FakeAgent('codex', ({ cwd }) => {
      doc = readFileSync(join(cwd, 'documento.md'), 'utf8');
      items = readFileSync(join(cwd, 'itens.json'), 'utf8');
      return [{ type: 'texto', text: JSON.stringify([
        { id: 'A1', veredito: 'presente', trecho: 'Validar as notas numa fila' },
        { id: 'X1', veredito: 'ausente' },
      ]) }, { type: 'fim' }];
    });
    const result = await runEval({ ...options, vezes: 1, hiddenNames: ['Marina'] }, fakes, () => undefined);
    expect(result.cases[0]?.runs[0]?.erro).toBeNull();
    const file = readFileSync(join(options.reports, '2026-12-18-ata-oculto', 'claude-online-2p-1.md'), 'utf8');
    for (const text of [doc, items, file, readFileSync(result.path, 'utf8')]) {
      expect(text).toContain('PESSOA_OCULTA_1 EMAIL_OCULTO_1 CPF_OCULTO_1 TELEFONE_OCULTO_1');
      expect(text).not.toMatch(/Marina|example|123\.456|98765/);
    }
  });

  it('oculta também os erros do juiz', { timeout: 90_000 }, async () => {
    const fakes = agents();
    fakes.codex = new FakeAgent('codex', () => [{ type: 'erro', message: 'Marina marina@example.org' }]);
    const result = await runEval({ ...options, vezes: 1, hiddenNames: ['Marina'] }, fakes, () => undefined);
    expect(result.report).toContain('PESSOA_OCULTA_1 EMAIL_OCULTO_1');
    expect(result.report).not.toMatch(/Marina|example/);
    expect(result.passed).toBe(false);
  });

  it('não aprova uma rodada cancelada', async () => {
    const result = await runEval({ ...options, signal: AbortSignal.abort() }, agents(), () => undefined);
    expect(result.passed).toBe(false);
    expect(result.report).toContain('0 de 2');
    expect(result.report).toContain('**não**');
  });

  it('documento que não sai vira erro da execução, sem parar o eval', async () => {
    const silent = { ...agents(), claude: new FakeAgent('claude', () => [{ type: 'fim' }]) };
    const { cases } = await runEval({ ...options, vezes: 1 }, silent, () => undefined);
    expect(cases[0]?.runs[0]?.erro).toBe(`O agente não escreveu ata/${MEETING}.md.`);
    expect(cases[0]?.summary.passa).toBe(false);
  });
});

describe('CLI', () => {
  it.each(['--vezes Infinity', '--vezes 1.5', '--vezes 0', '--vezes 9007199254740992', '--ocultar', '--ocultar --reserva',
    '--ocultar a,,b', '--vezes 1 --vezes 2', '--desconhecida x', '--casos inexistente', '--juiz xyz', '--arquitetura pasta'])(
    'recusa %s antes do login', async (flags) => {
      const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
      try {
        expect(await main(['--etapa', 'ata', '--dataset', options.dataset, ...flags.split(' ')], dir)).toBe(1);
        expect(error).toHaveBeenCalledWith(expect.stringContaining('Uso:'));
      } finally {
        error.mockRestore();
      }
    },
  );
});
