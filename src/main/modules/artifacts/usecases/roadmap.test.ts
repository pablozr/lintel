import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse, stringify } from 'yaml';
import { zip } from '../adapters/zip';
import type { ArtifactsDeps, ZipEntry } from '../ports';
import { exportPackage } from './export-package';
import { loadRoadmap } from './load-roadmap';
import { refreshStage } from './refresh-stage';

const REQUIREMENTS = `
projeto: Loja
funcionais:
  - id: RF-01
    texto: O cliente faz um pedido.
    criterios: [O pedido aparece na lista.]
    origem: { reuniao: 2026-12-10-1400, t: "12:34", falante: Marina }
  - id: RF-02
    texto: A loja avisa por e-mail.
    criterios: [O e-mail chega.]
    inferido: true
nao_funcionais: []
regras: []
glossario: []
perguntas: []
`;
const decision = (id: string, requirement: string) => ({
  id,
  titulo: `Escolha ${id}`,
  decisao: 'Usar PostgreSQL.',
  motivo: 'É simples.',
  requisitos: [requirement],
  nos: ['api'],
  alternativas: [{ opcao: 'MySQL', descartada_porque: 'Ninguém conhece.' }],
  tradeoffs: ['Nenhum.'],
  fontes: [{ titulo: 'Doc', url: 'https://www.postgresql.org' }],
});
const DECISIONS = stringify({ decisoes: [decision('D-01', 'RF-01'), decision('D-02', 'RF-02')], componentes: [], chokepoints: [], constituicao: [], constituicao_sugerida: [] });

const adr = (numero: string, decisoes: string[], extra: object = {}) => ({
  numero,
  titulo: `Usar a opção ${numero}`,
  estado: 'aceita',
  data: '2026-12-22',
  decisoes,
  contexto: 'Contexto.',
  decisao: 'Decisão.',
  alternativas: [{ opcao: 'Outra', porque: 'Cara.' }],
  consequencias: ['Fica simples.'],
  ...extra,
});
const task = (id: string, depende_de: string[] = []) => ({ id, tarefa: `Fazer ${id}`, depende_de });
const phase = (numero: number, extra: object = {}) => ({
  numero,
  nome: `Parte ${numero}`,
  depende_de: numero > 1 ? [numero - 1] : [],
  adrs: [`000${numero}`],
  requisitos: [`RF-0${numero}`],
  objetivo: 'Entregar.',
  entra: [task(`T-${numero}1`), task(`T-${numero}2`), task(`T-${numero}3`, [`T-${numero}1`])],
  fica_fora: ['O resto.'],
  entregaveis: ['A tela.'],
  pronto_quando: [{ criterio: 'Roda.', verificar: 'npm test' }],
  notas: [],
  ...extra,
});
const ADRS = { modo: 'completo', adrs: [adr('0001', ['D-01']), adr('0002', ['D-02'])] };
const ROADMAP = { projeto: 'Loja', modo: 'completo', resumo: 'Uma loja.', regras: ['Tudo passa pela API.'], fases: [phase(1), phase(2)] };

function project(files: Record<string, string>) {
  const disk = new Map(Object.entries({ 'requisitos/requisitos.yaml': REQUIREMENTS, 'arquitetura/decisoes.yaml': DECISIONS, ...files }));
  const zipped: ZipEntry[] = [];
  const deps: ArtifactsDeps = {
    files: {
      assertPlainFolder: async () => undefined,
      readBytes: async () => null,
      writeBytes: async () => undefined,
      read: async (_dir, path) => disk.get(path) ?? null,
      write: async (_dir, path, text) => void disk.set(path, text),
      list: async (_dir, folder) => [...disk.keys()].filter((p) => p.startsWith(`${folder}/`)).map((p) => p.slice(folder.length + 1)),
      remove: async (_dir, path) => void disk.delete(path),
      meetingSegments: async () => new Map([['2026-12-10-1400', [{ clock: '12:34', speaker: 'Marina', text: 'O cliente pede pelo site.' }]]]),
    },
    stages: { dir: async () => 'C:/p', stage: async () => ({ dir: 'C:/p', projectName: 'Loja', versions: [{ hash: 'h', date: '', message: '' }] }) },
    printer: { print: async () => new Uint8Array([37, 80, 68, 70]) },
    pdf: { choose: async (name) => name, write: async () => undefined },
    zip: (entries) => (zipped.push(...entries), new Uint8Array([1])),
    commits: { tracked: async () => [], ignored: async () => [], commit: async () => undefined, read: async () => null },
    issues: {} as ArtifactsDeps['issues'],
    images: { choose: async () => null },
    agentActive: () => false,
    clock: { now: () => '2026-12-22T10:00:00' },
  };
  return { disk, deps, zipped };
}
const full = (adrs: object = ADRS, roadmap: object = ROADMAP) => project({ 'adr/adrs.yaml': stringify(adrs), 'roadmap/roadmap.yaml': stringify(roadmap) });
const problemsOf = async (adrs: object, roadmap: object = ROADMAP) => (await loadRoadmap(full(adrs, roadmap).deps, 'C:/p')).problems;

it('a decisão com a ordem neutra (ADR-0052) gera as mesmas ADRs e o mesmo roadmap', async () => {
  const sides = { ganha_se: 'a', perde_se: 'b' };
  const framed = [decision('D-01', 'RF-01'), decision('D-02', 'RF-02')].map((d) => ({
    ...d,
    pergunta: 'Qual banco?',
    escolhida: { opcao: 'PostgreSQL', ...sides },
    alternativas: d.alternativas.map((a) => ({ ...a, ...sides })),
    mudaria_se: 'Se a RF-01 sair, MySQL serve.',
  }));
  const before = full();
  const after = full();
  after.disk.set('arquitetura/decisoes.yaml', stringify({ decisoes: framed, componentes: [], chokepoints: [] }));
  const view = await loadRoadmap(after.deps, 'C:/p');
  expect(view.problems).toEqual([]);
  expect(view).toEqual(await loadRoadmap(before.deps, 'C:/p'));
});

describe('loadRoadmap', () => {
  it('mantém a ordem das decisões na arquitetura e as origens de ADRs com número repetido', async () => {
    const { deps } = full({ modo: 'rapido', adrs: [adr('0001', ['D-02', 'D-01', 'D-02']), adr('0001', ['D-02'])] });
    const view = await loadRoadmap(deps, 'C:/p');
    expect(view.adrs.map((a) => a.origins.map((o) => o.requirement))).toEqual([['RF-01', 'RF-02'], ['RF-02']]);
  });

  it('lê só a origem que a ADR alcança, mesmo substituída e com ID de requisito repetido', async () => {
    const { deps, disk } = full({ ...ADRS, adrs: [adr('0001', ['D-01'], { estado: 'substituida' })] });
    const item = (id: string, reuniao: string) => ({ id, origem: { reuniao, t: '00:00' } });
    disk.set('requisitos/requisitos.yaml', stringify({
      funcionais: [item('RF-01', 'primeira'), item('RF-02', 'outra'), item('RF-01', 'ultima')],
    }));
    deps.files.meetingSegments = async (_, names) => {
      expect(names).toEqual(new Set(['ultima']));
      return new Map([['ultima', [{ clock: '00:00', speaker: 'Ana', text: 'Fala.' }]]]);
    };
    const view = await loadRoadmap(deps, 'C:/p');
    expect(view.adrs[0]?.origins[0]?.speech?.quote).toBe('Fala.');
  });

  it('sem nada escrito, só sugere o modo pelo tamanho', async () => {
    const view = await loadRoadmap(project({}).deps, 'C:/p');
    expect(view).toMatchObject({ mode: null, suggestion: { mode: 'rapido', requirements: 2, decisions: 2 }, problems: [], warnings: [] });
  });

  it('segue da ADR à fala, põe as tarefas em ondas e avisa da ADR sem fala', async () => {
    const view = await loadRoadmap(full().deps, 'C:/p');
    expect(view.problems).toEqual([]);
    expect(view.adrs[0]?.path).toBe('adr/0001-usar-a-opcao-0001.md');
    expect(view.adrs[0]?.origins[0]?.speech).toEqual({ meeting: '2026-12-10-1400', time: '12:34', speaker: 'Marina', quote: 'O cliente pede pelo site.' });
    expect(view.phases[0]?.waves.map((w) => w.map((t) => t.id))).toEqual([['T-11', 'T-12'], ['T-13']]);
    expect(view.warnings).toEqual(['ADR 0002: nenhuma fala de reunião a sustenta; os requisitos dela são inferidos.']);
  });

  it('lê o número da ADR com ou sem aspas', async () => {
    const source = stringify(ADRS).replaceAll('"0001"', '0001');
    expect(parse(source).adrs[0].numero).toBe(1);
    const view = await loadRoadmap(project({ 'adr/adrs.yaml': source, 'roadmap/roadmap.yaml': stringify(ROADMAP) }).deps, 'C:/p');
    expect(view.problems).toEqual([]);
    expect(view.adrs[0]?.number).toBe('0001');
  });

  it('confere as ADRs contra a arquitetura', async () => {
    expect(await problemsOf({ ...ADRS, adrs: [adr('0001', ['D-01'])] })).toEqual([
      'D-02: nenhuma ADR registra esta decisão.',
      'Fase 2: cita a ADR 0002, que não existe.',
    ]);
    expect(await problemsOf({ ...ADRS, adrs: [adr('0001', ['D-01', 'D-02']), adr('0002', ['D-02', 'D-09'])] })).toEqual([
      'ADR 0001: no modo completo, cada ADR registra uma decisão só.',
      'ADR 0002: no modo completo, cada ADR registra uma decisão só.',
      'ADR 0002: a decisão D-02 já está na ADR 0001. Se a decisão mudou, marque a antiga como substituida.',
      'ADR 0002: cita a decisão D-09, que não existe em decisoes.yaml.',
    ]);
  });

  it('a ADR substituída não conta, e a fase precisa citar a nova', async () => {
    const adrs = { ...ADRS, adrs: [adr('0001', ['D-07'], { estado: 'substituida', substituida_por: '0003' }), adr('0002', ['D-02']), adr('0003', ['D-01'])] };
    expect(await problemsOf(adrs)).toEqual([
      'Fase 1: cita a ADR 0001, que foi substituída pela 0003.',
      'ADR 0003: nenhuma fase cita esta ADR.',
    ]);
    expect(await problemsOf(adrs, { ...ROADMAP, fases: [phase(1, { adrs: ['0003'] }), phase(2)] })).toEqual([]);
  });

  it('confere as fases nos dois sentidos, as dependências e os ciclos', async () => {
    const fases = [
      phase(1, { depende_de: [2], entra: [task('T-01', ['T-02']), task('T-02', ['T-01'])] }),
      phase(2, { requisitos: ['RF-09'], entra: [task('T-01', ['T-99'])] }),
    ];
    expect(await problemsOf(ADRS, { ...ROADMAP, fases })).toEqual([
      'Fase 1: só pode depender de uma fase de número menor, e cita a 2.',
      'Fase 1: dependência em círculo entre T-01, T-02.',
      'Fase 2: cita o requisito RF-09, que não existe.',
      'Fase 2, T-01: ID repetido; a numeração das tarefas segue de uma fase para a outra.',
      'Fase 2, T-01: depende de T-99, que não é uma tarefa desta fase. Dependência entre fases vai no depende_de da fase.',
      'RF-02: nenhuma fase entrega este requisito.',
    ]);
  });

  it('exige o modo igual nos dois arquivos e critério verificável', async () => {
    expect(await problemsOf(ADRS, { ...ROADMAP, modo: 'rapido' })).toEqual([
      'roadmap.yaml está no modo rapido, mas adrs.yaml está no modo completo.',
      'No modo rápido, o roadmap tem uma fase só.',
    ]);
    const [problem] = await problemsOf(ADRS, { ...ROADMAP, fases: [phase(1, { pronto_quando: [{ criterio: 'Roda.' }] })] });
    expect(problem).toContain('pronto_quando[0].verificar: falta verificar');
  });
});

describe('refreshStage no roadmap', () => {
  it('com as ADRs prontas e sem roadmap, chama a skill roadmap', async () => {
    const p = project({ 'adr/adrs.yaml': stringify(ADRS) });
    const result = await refreshStage(p.deps, 'roadmap', 'C:/p', 'adr');
    expect(result).toMatchObject({ problems: [], next: { skill: 'roadmap', problems: [] } });
    expect(p.disk.get('adr/0001-usar-a-opcao-0001.md')).toContain('> Marina: "O cliente pede pelo site."');
    expect(p.disk.has('AGENTS.md')).toBe(false);
  });

  it('não segue enquanto as ADRs têm erro, e com tudo certo termina', async () => {
    const broken = project({ 'adr/adrs.yaml': stringify({ ...ADRS, adrs: [adr('0001', ['D-01'])] }) });
    expect(await refreshStage(broken.deps, 'roadmap', 'C:/p', 'adr')).toMatchObject({ problems: ['D-02: nenhuma ADR registra esta decisão.'], next: null });
    const p = full();
    expect(await refreshStage(p.deps, 'roadmap', 'C:/p', 'adr')).toMatchObject({ problems: [], next: null });
    expect((await refreshStage(p.deps, 'roadmap', 'C:/p', 'roadmap')).written).toEqual([]);
  });

  it('gera os documentos, apaga só os que ele mesmo gerou e respeita o AGENTS.md da pessoa', async () => {
    const p = full();
    p.disk.set('adr/0001-nome-velho.md', '# Velho\n\n_Gerado pelo Lintel de adrs.yaml._\n');
    p.disk.set('adr/minhas-notas.md', 'Escrito à mão.');
    p.disk.set('AGENTS.md', 'Meu guia.');
    p.disk.set('projeto/constituicao.md', '- **C-01:** Só PostgreSQL. (proíbe: MySQL)');
    await refreshStage(p.deps, 'roadmap', 'C:/p', 'roadmap');
    expect(p.disk.has('adr/0001-nome-velho.md')).toBe(false);
    expect(p.disk.get('adr/minhas-notas.md')).toBe('Escrito à mão.');
    expect(p.disk.get('AGENTS.md')).toBe('Meu guia.');
    expect((await loadRoadmap(p.deps, 'C:/p')).warnings).toContain('O AGENTS.md do projeto não foi escrito pelo Lintel e ficou como estava.');
    p.disk.delete('AGENTS.md');
    await refreshStage(p.deps, 'roadmap', 'C:/p', 'roadmap');
    expect(p.disk.get('AGENTS.md')).toContain('- **C-01.** Só PostgreSQL. (proíbe: MySQL)\n- Tudo passa pela API.');
    const md = p.disk.get('roadmap/fase-1-parte-1.md') ?? '';
    expect(md).toContain('Estado: próxima');
    expect(md).toContain('ADRs: [0001](../adr/0001-usar-a-opcao-0001.md)');
    expect(md).toContain('### Onda 1 (em paralelo)\n\n- [ ] **T-11.** Fazer T-11\n- [ ] **T-12.** Fazer T-12');
    expect(md).toContain('- O pedido aparece na lista.');
    expect(p.disk.get('roadmap/fase-2-parte-2.md')).toContain('Estado: não iniciada');
  });

  it('um yaml quebrado não apaga os documentos da versão anterior', async () => {
    const p = full();
    await refreshStage(p.deps, 'roadmap', 'C:/p', 'roadmap');
    const before = p.disk.size;
    p.disk.set('roadmap/roadmap.yaml', 'fases: [');
    expect((await refreshStage(p.deps, 'roadmap', 'C:/p', 'roadmap')).problems[0]).toContain('não é um YAML válido');
    expect(p.disk.size).toBe(before);
  });
});

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1]);

describe('exportPackage', () => {
  it('junta requisitos, diagrama, roadmap, ADRs e AGENTS.md', async () => {
    const p = full();
    p.disk.set('requisitos/requisitos.md', '# Requisitos');
    expect(await exportPackage(p.deps, 'p', PNG)).toBe('loja-pacote-v1.zip');
    expect(p.zipped.map((e) => e.path)).toEqual([
      'requisitos.pdf',
      'arquitetura.png',
      'adr/README.md',
      'adr/0001-usar-a-opcao-0001.md',
      'adr/0002-usar-a-opcao-0002.md',
      'roadmap/README.md',
      'roadmap/fase-1-parte-1.md',
      'roadmap/fase-2-parte-2.md',
      'AGENTS.md',
    ]);
  });

  it('diz o que falta e recusa imagem que não é PNG', async () => {
    await expect(exportPackage(full().deps, 'p', PNG)).rejects.toThrow('requisitos/requisitos.md');
    await expect(exportPackage(full().deps, 'p', new Uint8Array([1]))).rejects.toThrow('PNG');
  });
});

it('o zip abre num leitor de verdade, com acento no conteúdo e no nome', () => {
  const dir = mkdtempSync(join(tmpdir(), 'lintel-zip-'));
  try {
    const text = 'Ação '.repeat(500);
    writeFileSync(join(dir, 'a.zip'), zip([{ path: 'adr/decisão.md', bytes: new TextEncoder().encode(text) }, { path: 'vazio.md', bytes: new Uint8Array() }]));
    // O tar do Windows (bsdtar) lê zip e confere o CRC.
    const result = spawnSync(process.platform === 'win32' ? 'C:/Windows/System32/tar.exe' : 'bsdtar', ['-xf', 'a.zip'], { cwd: dir });
    expect(result.status, String(result.stderr)).toBe(0);
    expect(readFileSync(join(dir, 'vazio.md'), 'utf8')).toBe('');
    expect(readFileSync(join(dir, 'adr', 'decisão.md'), 'utf8')).toBe(text);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// Cada conferência abre dois processos do dependency-cruiser.
describe('pacote com regras de dependência, com o dependency-cruiser de verdade', { timeout: 120_000 }, () => {
  const TOOL = join(process.cwd(), 'node_modules/dependency-cruiser/bin/dependency-cruiser.mjs');
  const RULES = [
    { origem: 'src/domain/', proibido: 'src/db/', motivo: 'O domínio não conhece o banco.' },
    { origem: 'src/domain/', proibido: 'pg', motivo: 'O domínio não fala SQL.' },
  ];
  const RULED = {
    ...ADRS,
    adrs: [
      adr('0001', ['D-01'], { regras: RULES }),
      adr('0002', ['D-02']),
    ],
  };

  /** Exporta, grava o zip de verdade num repositório mínimo e o extrai na raiz, como o dev faz. */
  async function unpacked(adrs: object, files: Record<string, string>, links: Record<string, string> = {}) {
    const dir = mkdtempSync(join(tmpdir(), 'lintel-regras-'));
    const p = full(adrs);
    p.disk.set('requisitos/requisitos.md', '# Requisitos');
    p.deps.zip = zip;
    p.deps.pdf.write = async (_target, bytes) => void writeFileSync(join(dir, 'pacote.zip'), bytes);
    await exportPackage(p.deps, 'p', new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0]));
    const tar = spawnSync(process.platform === 'win32' ? 'C:/Windows/System32/tar.exe' : 'bsdtar', ['-xf', 'pacote.zip'], { cwd: dir });
    expect(tar.status, String(tar.stderr)).toBe(0);
    for (const [path, text] of Object.entries(files)) {
      mkdirSync(dirname(join(dir, path)), { recursive: true });
      writeFileSync(join(dir, path), text);
    }
    // O que o npm, o pnpm e o yarn fazem com um pacote do workspace.
    for (const [name, target] of Object.entries(links)) {
      mkdirSync(dirname(join(dir, 'node_modules', name)), { recursive: true });
      symlinkSync(join(dir, target), join(dir, 'node_modules', name), 'junction');
    }
    const check = () => {
      const run = spawnSync(process.execPath, ['.github/lintel/conferir-dependencias.mjs', TOOL], { cwd: dir, encoding: 'utf8', env: { ...process.env, GITHUB_ACTIONS: '' } });
      return { status: run.status, output: run.stdout + run.stderr };
    };
    return { dir, check, remove: () => rmSync(dir, { recursive: true, force: true }) };
  }

  const CLEAN = {
    'src/domain/order.ts': "import { money } from './money';\nexport const total = money;\n",
    'src/domain/money.ts': 'export const money = 1;\n',
    'src/db/client.ts': "import { total } from '../domain/order';\nimport 'pg';\nexport const saved = total;\n",
    'package.json': '{"dependencies":{"pg":"^8"}}',
  };

  it('passa limpo e reprova a violação plantada, citando a ADR', async () => {
    const repo = await unpacked(RULED, CLEAN);
    try {
      const clean = repo.check();
      expect(clean.status, clean.output).toBe(0);
      expect(clean.output).not.toContain('AVISO');

      // Import de tipo também é dependência.
      writeFileSync(join(repo.dir, 'src/domain/money.ts'), "import type { saved } from '../db/client';\nexport const money: typeof saved = 1;\n");
      const folder = repo.check();
      expect(folder.status, folder.output).not.toBe(0);
      expect(folder.output).toContain('adr-0001-usar-a-opcao-0001-1');
      expect(folder.output).toContain('ADR 0001, "Usar a opção 0001": O domínio não conhece o banco.');

      writeFileSync(join(repo.dir, 'src/domain/money.ts'), "import 'pg';\nexport const money = 1;\n");
      const missing = repo.check();
      expect(missing.status, missing.output).not.toBe(0);
      expect(missing.output).toContain('O domínio não fala SQL.');

      mkdirSync(join(repo.dir, 'node_modules/pg'), { recursive: true });
      writeFileSync(join(repo.dir, 'node_modules/pg/package.json'), '{"name":"pg","main":"index.js"}');
      writeFileSync(join(repo.dir, 'node_modules/pg/index.js'), '');
      const installed = repo.check();
      expect(installed.status, installed.output).not.toBe(0);
      expect(installed.output).toContain('O domínio não fala SQL.');
    } finally {
      repo.remove();
    }
  });

  it('reprova com 256 violações, que como código de saída virariam 0 no Linux', async () => {
    const many = Object.fromEntries(Array.from({ length: 256 }, (_, i) => [`src/domain/f${i}.ts`, "import '../db/client';\n"]));
    const repo = await unpacked(RULED, { ...CLEAN, ...many });
    try {
      const { status, output } = repo.check();
      expect(status, output.slice(-300)).toBe(1);
    } finally {
      repo.remove();
    }
  });

  it('avisa quando a pasta da regra não tem nenhum arquivo', async () => {
    const repo = await unpacked(RULED, { 'src/index.ts': 'export {};\n' });
    try {
      const { status, output } = repo.check();
      expect(status, output).toBe(0);
      expect(output).toContain('AVISO: adr-0001-usar-a-opcao-0001-1: nenhum arquivo JS/TS na pasta de origem');
      expect(output).toContain('nenhum arquivo JS/TS na pasta de destino');
    } finally {
      repo.remove();
    }
  });

  it('falha quando a ferramenta não roda', async () => {
    const repo = await unpacked(RULED, { ...CLEAN, 'tsconfig.json': '{}' });
    try {
      writeFileSync(join(repo.dir, '.github/lintel/dependencias.json'), '{ isto não é json');
      const { status, output } = repo.check();
      expect(status, output).not.toBe(0);
    } finally {
      repo.remove();
    }
  });

  it('pasta com caracteres especiais do Windows continua sendo só uma pasta', async () => {
    const origem = "src/(área) [id] $0 %x% & ^'/";
    const repo = await unpacked(
      { ...RULED, adrs: [adr('0001', ['D-01'], { regras: [{ origem, proibido: 'src/db/', motivo: 'Isolada.' }] }), adr('0002', ['D-02'])] },
      { 'src/db/client.ts': 'export const db = 1;\n', [`${origem}a.ts`]: "import '../db/client';\n" },
    );
    try {
      const { status, output } = repo.check();
      expect(status, output).not.toBe(0);
      expect(output).toContain('Isolada.');
    } finally {
      repo.remove();
    }
  });

  const ruled = (...regras: [origem: string, proibido: string][]) => ({
    ...RULED,
    adrs: [adr('0001', ['D-01'], { regras: regras.map(([origem, proibido]) => ({ origem, proibido, motivo: 'Isolada.' })) }), adr('0002', ['D-02'])],
  });

  const DECLARED = JSON.stringify({ dependencies: { sqlite: '^5', test: '^3', sea: '^2' } });
  it.each<[string, string, number]>([
    ['node:sqlite', 'node:sqlite', 1],
    ['node:test', 'node:test/reporters', 1],
    ['node:sea', 'node:sea', 1],
    ['node:fs', 'fs', 1],
    ['fs', 'node:fs', 1],
    ['node:fs', 'node:fs/promises', 1],
    ['sqlite', 'sqlite', 1],
    ['sqlite', 'node:sqlite', 0],
    ['node:sqlite', 'sqlite', 0],
    ['test', 'node:test', 0],
    ['node:test', 'test', 0],
    ['sea', 'node:sea', 0],
    ['node:sea', 'sea', 0],
  ])('proibido %s com o import de %s sai com %i', async (proibido, spec, expected) => {
    const repo = await unpacked(ruled(['src/domain/', proibido]), { 'src/domain/a.ts': `import '${spec}';\n`, 'package.json': DECLARED });
    try {
      const { status, output } = repo.check();
      expect(status, output).toBe(expected);
    } finally {
      repo.remove();
    }
  });

  /** Confere um repositório temporário e devolve a saída. */
  async function checked(regras: [string, string][], files: Record<string, string>, links: Record<string, string> = {}) {
    const repo = await unpacked(ruled(...regras), files, links);
    try {
      return repo.check();
    } finally {
      repo.remove();
    }
  }

  const DB = {
    'packages/db/package.json': '{"name":"@acme/db","main":"src/index.ts"}',
    'packages/db/src/index.ts': 'export const db = 1;\n',
    'packages/db/src/x.ts': 'export const x = 1;\n',
  };
  const BY_NAME: [string, string][] = [['packages/api/src/domain/', '@acme/db']];
  const importing = (spec: string, extra: Record<string, string> = {}) => ({ ...DB, 'packages/api/src/domain/a.ts': `import '${spec}';\n`, ...extra });
  const paths = JSON.stringify({ compilerOptions: { paths: { '@acme/db': ['./packages/db/src'], '@acme/db/*': ['./packages/db/src/*'], '@dados/*': ['./packages/db/src/*'] } } });

  it.each<[string, Record<string, string>, Record<string, string>]>([
    ['link na raiz', importing('@acme/db'), { '@acme/db': 'packages/db' }],
    ['link no node_modules do pacote', importing('@acme/db'), {}],
    ['apelido do tsconfig', importing('@acme/db', { 'tsconfig.json': paths }), {}],
    ['subcaminho', importing('@acme/db/src/x'), { '@acme/db': 'packages/db' }],
    ['subcaminho por apelido', importing('@acme/db/x', { 'tsconfig.json': paths }), {}],
  ])('a regra pelo nome do pacote interno reprova com %s', async (kind, files, links) => {
    const repo = await unpacked(ruled(...BY_NAME), files, links);
    try {
      if (kind === 'link no node_modules do pacote') {
        mkdirSync(join(repo.dir, 'packages/api/node_modules/@acme'), { recursive: true });
        symlinkSync(join(repo.dir, 'packages/db'), join(repo.dir, 'packages/api/node_modules/@acme/db'), 'junction');
      }
      const { status, output } = repo.check();
      expect(status, output).toBe(1);
      expect(output).toContain('adr-0001-usar-a-opcao-0001-1');
    } finally {
      repo.remove();
    }
  });

  it('a regra pelo nome não pega apelido de outro nome nem pacote vizinho', async () => {
    const { status, output } = await checked(BY_NAME, importing('@dados/x', { 'tsconfig.json': paths, 'packages/api/src/domain/b.ts': "import '@acme/dbx';\n" }));
    expect(status, output).toBe(0);
  });

  it('apelido com o nome do pacote avisa se nenhum package.json o declara, e reprova se declara', async () => {
    const files = { 'tsconfig.json': '{"compilerOptions":{"paths":{"pg":["./src/shim"]}}}', 'src/shim.ts': 'export {};\n', 'src/domain/a.ts': "import 'pg';\n" };
    const alias = await checked([['src/domain/', 'pg']], files);
    expect(alias.status, alias.output).toBe(0);
    expect(alias.output).toContain('AVISO: o import "pg" em "src/domain/a.ts" aponta para "src/shim.ts"');
    const declared = await checked([['src/domain/', 'pg']], { ...files, 'package.json': '{"devDependencies":{"pg":"^8"}}' });
    expect(declared.status, declared.output).toBe(1);
  });

  it('import local não resolvido só é pacote se um package.json o declara', async () => {
    const files = {
      'web/tsconfig.json': '{"compilerOptions":{"baseUrl":"."}}',
      'web/graphql/q.ts': 'export {};\n',
      'web/src/a.ts': "import 'graphql/q';\n",
    };
    const local = await checked([['web/src/', 'graphql']], files);
    expect(local.status, local.output).toBe(0);
    expect(local.output).toContain('AVISO: o import "graphql/q" em "web/src/a.ts" não foi resolvido');
    const declared = await checked([['web/src/', 'graphql']], { ...files, 'web/package.json': '{"dependencies":{"graphql":"^16"}}' });
    expect(declared.status, declared.output).toBe(1);
  });

  it('a pasta que só o `main` alcança não reprova quando o `exports` leva a outro lugar', async () => {
    const files = {
      'packages/db/package.json': '{"name":"@acme/db","main":"legacy/index.js","exports":"./src/index.js"}',
      'packages/db/legacy/index.js': '',
      'packages/db/src/index.js': '',
      'packages/api/src/domain/a.js': "import '@acme/db';\n",
    };
    const link = { '@acme/db': 'packages/db' };
    const allowed = await checked([['packages/api/src/domain/', 'packages/db/legacy/']], files, link);
    expect(allowed.status, allowed.output).toBe(0);
    const forbidden = await checked([['packages/api/src/domain/', 'packages/db/src/']], files, link);
    expect(forbidden.status, forbidden.output).toBe(1);
  });

  it('avisa dos .vue e .svelte da pasta com regra, que não são conferidos', async () => {
    const files = { 'src/db/c.js': '', 'src/domain/a.js': '', 'src/fora/b.vue': '' };
    const none = await checked([['src/domain/', 'src/db/']], files);
    expect(none.output).not.toContain('.vue');
    const some = await checked([['src/domain/', 'src/db/']], { ...files, 'src/domain/B.vue': "<script>import '../db/c'</script>", 'src/domain/x/C.svelte': '' });
    expect(some.status, some.output).toBe(0);
    expect(some.output).toContain('AVISO: 2 arquivo(s) .vue ou .svelte em pasta com regra não são conferidos: src/domain/B.vue, src/domain/x/C.svelte.');
  });

  it('dois imports do mesmo arquivo: a regra pelo nome pega o que usa o nome do pacote', async () => {
    const files = importing('@acme/db', { 'packages/api/src/domain/a.ts': "import '../../../db/src/index';\nimport '@acme/db';\n" });
    const { status, output } = await checked(BY_NAME, files, { '@acme/db': 'packages/db' });
    expect(status, output).toBe(1);
    expect(output).toContain('(import "@acme/db")');
  });

  it('o import com .js reprova quando o arquivo é .ts', async () => {
    const { status, output } = await checked([['src/domain/', 'src/db/']], { 'src/db/client.ts': 'export {};\n', 'src/domain/a.ts': "import '../db/client.js';\n" });
    expect(status, output).toBe(1);
  });

  it('pacote de nome parecido não é o proibido', async () => {
    const { status, output } = await checked([['src/', 'db'], ['src/', '@acme/db']], {
      'package.json': JSON.stringify({ dependencies: { db: '1', 'db-x': '1', '@acme/db': '1', '@acme/db-core': '1' } }),
      'src/a.ts': "import 'db-x';\nimport '@acme/db-core/x';\n",
    });
    expect(status, output).toBe(0);
  });

  it.each<[string, string]>([
    ['require', "const c = require('../db/client');\n"],
    ['import type', "import type { T } from '../db/client';\n"],
    ['export *', "export * from '../db/client';\n"],
    ['#imports para uma pasta', "import '#db';\n"],
    ['#imports para um pacote', "import '#pg';\n"],
    ['require de pacote', "const pg = require('pg');\n"],
    ['import type de pacote', "import type { T } from 'pg';\n"],
    ['export * de pacote', "export * from 'pg';\n"],
  ])('reprova %s', async (_case, source) => {
    const { status, output } = await checked(
      [['src/domain/', 'src/db/'], ['src/domain/', 'pg']],
      {
        'package.json': '{"imports":{"#db":"./src/db/client.js","#pg":"pg"},"dependencies":{"pg":"^8"}}',
        'node_modules/pg/package.json': '{"name":"pg","main":"index.js"}',
        'node_modules/pg/index.js': '',
        'src/db/client.js': '',
        'src/domain/a.ts': source,
      },
    );
    expect(status, output).toBe(1);
  });

  const DOMAIN = 'packages/api/src/domain/';
  /** Um monorepo em que o domínio importa o pacote interno `@acme/db`, ligado em node_modules. */
  const workspace = (manifest: object, spec = '@acme/db', regras: [string, string][] = [[DOMAIN, 'packages/db/']]) =>
    unpacked(
      ruled(...regras),
      {
        [`${DOMAIN}a.ts`]: `import '${spec}';\n`,
        'packages/db/package.json': JSON.stringify({ name: '@acme/db', ...manifest }),
        'packages/db/src/index.ts': 'export const db = 1;\n',
      },
      { '@acme/db': 'packages/db' },
    );

  it.each<[string, object, string?]>([
    ['main no src', { main: 'src/index.ts' }],
    ['exports no src', { exports: { '.': './src/index.ts' } }],
    ['exports sem o ponto', { exports: './src/index.ts' }],
    ['exports só de um subcaminho', { exports: { './x': './src/index.ts' } }, '@acme/db/x'],
    ['main no src e exports no dist', { main: 'src/index.ts', exports: { '.': './dist/index.js' } }],
    ['types no dist e default no src', { main: 'src/index.ts', exports: { '.': { types: './dist/index.d.ts', default: './src/index.ts' } } }],
    ['subcaminho fora do exports', { exports: { '.': './src/index.ts' } }, '@acme/db/src/index'],
  ])('monorepo com %s: a regra de pasta reprova', async (_case, manifest, spec) => {
    const repo = await workspace(manifest, spec);
    try {
      const { status, output } = repo.check();
      expect(status, output).toBe(1);
      expect(output).toContain('adr-0001-usar-a-opcao-0001-1');
      expect(output).not.toContain('não foi resolvido e a regra não o conferiu');
    } finally {
      repo.remove();
    }
  });

  it('com o dist não compilado, avisa qual import não conferiu; a regra pelo nome do pacote reprova', async () => {
    const manifest = { exports: { '.': './dist/index.js' } };
    const folder = await workspace(manifest);
    const both = await workspace(manifest, '@acme/db', [[DOMAIN, 'packages/db/'], [DOMAIN, '@acme/db']]);
    try {
      const warned = folder.check();
      expect(warned.status, warned.output).toBe(0);
      expect(warned.output).toContain(`AVISO: o import "@acme/db" em "${DOMAIN}a.ts" não foi resolvido e a regra não o conferiu.`);
      const named = both.check();
      expect(named.status, named.output).toBe(1);
    } finally {
      folder.remove();
      both.remove();
    }
  });

  it('não deixa o código do projeto mandar comando no log, e limita os avisos', async () => {
    const imports = Array.from({ length: 12 }, (_, i) => `import './nao-existe-${String(i).padStart(2, '0')}';`);
    const repo = await unpacked(ruled(['src/domain/', 'src/db/']), {
      'src/db/client.ts': 'export const db = 1;\n',
      'src/domain/##[add-mask]a.ts': "import '../db/client';\n",
      'src/domain/b.ts': `import './x##[error]y\\n::error::z###[w]';\n${imports.join('\n')}\n`,
    });
    try {
      const { status, output } = repo.check();
      expect(status, output).toBe(1);
      expect(output).not.toContain('##[');
      expect(output).not.toContain('::');
      expect(output.match(/AVISO: o import /g)).toHaveLength(10);
      expect(output).toContain('AVISO: 13 imports não resolvidos em pastas com regra; só os 10 primeiros aparecem acima.');
    } finally {
      repo.remove();
    }
  });

  it.each(['vue', 'svelte'])('avisa do .%s da pasta com regra mesmo quando um .ts o importa', async (ext) => {
    const { output } = await checked([['src/views/', 'src/db/']], {
      'src/db/client.ts': 'export {};\n',
      [`src/views/Home.${ext}`]: "<script>import '../db/client'</script>",
      'src/router.ts': `import './views/Home.${ext}';\n`,
    });
    expect(output).toContain(`não são conferidos: src/views/Home.${ext}.`);
    expect(output).toContain('nenhum arquivo JS/TS na pasta de origem');
  });

  it('reprova quem importa um .vue ou .json proibido, sem dizer que a pasta de destino não foi conferida', async () => {
    const { status, output } = await checked([['src/domain/', 'src/views/'], ['src/domain/', 'src/dados/']], {
      'src/views/Home.vue': '<template />',
      'src/dados/x.json': '{}',
      'src/domain/a.ts': "import '../views/Home.vue';\nimport '../dados/x.json';\n",
    });
    expect(status, output).toBe(1);
    expect(output).toContain('2 violação(ões)');
    expect(output).not.toContain('na pasta de destino');
  });

  const ALIAS = 'os apelidos de caminho dele não foram conferidos';
  it.each([
    ['sem nenhum .ts ainda', '{}'],
    ['herdando um pacote não instalado', '{"extends":"@acme/tsconfig/base"}'],
    ['herdando um arquivo gerado', '{"extends":"./.gerado/tsconfig.json"}'],
    ['com target desconhecido', '{"compilerOptions":{"target":"es2099"}}'],
    ['quebrado', '{ isto não é json'],
  ])('com o tsconfig %s, confere sem ele, avisa e continua reprovando violação', async (_case, tsconfig) => {
    const repo = await unpacked(ruled(['src/domain/', 'src/db/']), { 'tsconfig.json': tsconfig, 'src/db/client.js': '', 'src/domain/a.js': '' });
    try {
      const clean = repo.check();
      expect(clean.status, clean.output).toBe(0);
      expect(clean.output).toContain(ALIAS);
      writeFileSync(join(repo.dir, 'src/domain/a.js'), "import '../db/client';\n");
      const broken = repo.check();
      expect(broken.status, broken.output).toBe(1);
      expect(broken.output).toContain('Isolada.');
    } finally {
      repo.remove();
    }
  });

  it('com o tsconfig bom, o apelido de caminho é conferido e a violação não é repetida sem ele', async () => {
    const repo = await unpacked(ruled(['src/domain/', 'src/db/']), {
      'tsconfig.json': '{"compilerOptions":{"paths":{"@db/*":["./src/db/*"]}}}',
      'src/db/client.ts': 'export const db = 1;\n',
      'src/domain/a.ts': "import '@db/client';\n",
    });
    try {
      const { status, output } = repo.check();
      expect(status, output).toBe(1);
      expect(output).not.toContain(ALIAS);
    } finally {
      repo.remove();
    }
  });

  it('import em JSDoc num .js também é dependência', async () => {
    const repo = await unpacked(ruled(['src/domain/', 'src/db/']), {
      'src/db/client.js': 'export const db = 1;\n',
      'src/domain/a.js': "/** @type {typeof import('../db/client').db} */\nexport let x;\n",
    });
    try {
      const { status, output } = repo.check();
      expect(status, output).toBe(1);
    } finally {
      repo.remove();
    }
  });

  it('sem regra em vigor, o pacote não ganha arquivo', async () => {
    const p = full({ ...ADRS, adrs: [adr('0001', ['D-01'], { estado: 'proposta', regras: RULES }), adr('0002', ['D-02'])] });
    p.disk.set('requisitos/requisitos.md', '# Requisitos');
    await exportPackage(p.deps, 'p', new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0]));
    expect(p.zipped.some((e) => e.path.startsWith('.github/'))).toBe(false);
  });
});
