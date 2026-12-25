// O eval das falas sem requisito (`docs/evals/README.md`): tira de propósito alguns requisitos já
// prontos de cada caso, roda a skill `cobertura` e confere por código se as falas deles voltam na
// lista. A regra de quem sai e a de acerto ficam aqui, fixas, para a rodada não escolher o alvo.
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parse, stringify } from 'yaml';
import type { CoverageGap, ProviderId } from '../src/shared/contracts';
import { FsArtifactFiles, loadCoverage, refreshRequirements } from '../src/main/modules/artifacts';
import type { AgentPort } from '../src/main/modules/workflow';
import { openDatabase } from '../src/main/platform/db';
import { GitRepo } from '../src/main/platform/git';
import { createProject, PROJECT_ID, runStage, workflowDeps, type StageOptions } from './lib/project';

export interface CoverageEvalOptions {
  root: string;
  dataset: string;
  reports: string;
  agents: ProviderId[];
  vezes: number;
  cases: string[];
  /** Pasta com o `<caso>.yaml` de requisitos completos. */
  requirements: string;
  model: string | null;
  date: string;
  signal: AbortSignal;
}

/** Meta do backlog: a lista acha pelo menos 80% dos requisitos removidos. */
const FOUND_LIMIT = 0.8;
const REMOVED_PER_CASE = 5;
const SECTIONS = ['funcionais', 'nao_funcionais', 'regras'] as const;

interface RawItem {
  id: string;
  texto?: string;
  sobre?: string[];
  origem?: { reuniao: string; t: string };
}
type RawRequirements = Record<string, unknown>;

export interface Removed {
  id: string;
  text: string;
  meeting: string;
  time: string;
}

/**
 * Tira itens espaçados pela reunião, só entre os que são os únicos a citar a fala deles, e com eles
 * as perguntas em aberto sobre eles, que entregariam o pedido.
 */
export function prune(source: string, count = REMOVED_PER_CASE): { source: string; removed: Removed[] } {
  const data = parse(source) as RawRequirements;
  const list = (key: string) => (Array.isArray(data[key]) ? (data[key] as RawItem[]) : []);
  const key = (item: RawItem) => (item.origem ? `${item.origem.reuniao} ${item.origem.t}` : '');
  const items = SECTIONS.flatMap(list);
  const citations = [...items, ...list('perguntas')].map(key);
  const candidates = items
    .filter((item) => key(item) && citations.filter((c) => c === key(item)).length === 1)
    .sort((a, b) => a.origem!.reuniao.localeCompare(b.origem!.reuniao) || seconds(a.origem!.t) - seconds(b.origem!.t));
  const total = Math.min(count, candidates.length);
  // O meio de cada uma das `total` fatias da reunião.
  const chosen = Array.from({ length: total }, (_, i) => candidates[Math.floor(((i + 0.5) * candidates.length) / total)]!);
  const ids = new Set(chosen.map((item) => item.id));
  const pruned: RawRequirements = { ...data };
  for (const section of SECTIONS) if (data[section]) pruned[section] = list(section).filter((item) => !ids.has(item.id));
  if (data['perguntas']) pruned['perguntas'] = list('perguntas').filter((q) => !q.sobre?.some((id) => ids.has(id)));
  return {
    source: stringify(pruned),
    removed: chosen.map((item) => ({ id: item.id, text: item.texto ?? '', meeting: item.origem!.reuniao, time: item.origem!.t })),
  };
}

export interface CoverageScore {
  /** Cada requisito removido e a entrada da lista na fala dele (`exata`) ou numa vizinha. */
  results: { removed: Removed; match: 'exata' | 'vizinha' | null; request: string | null }[];
  listed: number;
  /** A fração das falas que contaria como acerto por acaso: as listadas e as vizinhas delas. */
  chance: number;
  problems: string[];
}

/** Acerto é a lista ter a fala de origem do requisito, ou a imediatamente antes ou depois dela. */
export function scoreCoverage(removed: readonly Removed[], gaps: readonly CoverageGap[], clocks: ReadonlyMap<string, readonly string[]>, problems: string[] = []): CoverageScore {
  const position = (meeting: string, time: string) => (clocks.get(meeting) ?? []).findIndex((clock) => seconds(clock) === seconds(time));
  const listed = gaps.map((gap) => ({ gap, at: position(gap.meeting, gap.time) }));
  const near = (meeting: string, at: number, reach: number) => listed.find((l) => at >= 0 && l.gap.meeting === meeting && Math.abs(l.at - at) <= reach)?.gap;
  let covered = 0;
  let total = 0;
  for (const [meeting, times] of clocks) {
    total += times.length;
    covered += times.filter((_, at) => near(meeting, at, 1)).length;
  }
  return {
    results: removed.map((item) => {
      const at = position(item.meeting, item.time);
      const exact = near(item.meeting, at, 0);
      const match = exact ?? near(item.meeting, at, 1);
      return { removed: item, match: exact ? 'exata' : match ? 'vizinha' : null, request: match?.request ?? null };
    }),
    listed: gaps.length,
    chance: total ? covered / total : 0,
    problems,
  };
}

interface CoverageRun {
  agent: ProviderId;
  caso: string;
  n: number;
  score: CoverageScore | null;
  /** O que a lista trouxe, para conferir à mão. */
  gaps: readonly CoverageGap[];
  error: string | null;
  seconds: number;
}

export async function runCoverageEval(options: CoverageEvalOptions, agents: Record<ProviderId, AgentPort>, log: (line: string) => void = console.log) {
  if (!options.cases.length) throw new Error(`Nenhum caso em ${options.dataset}. Veja docs/evals/README.md.`);
  const runs: CoverageRun[] = [];
  for (const agent of options.agents) {
    // Um caso não depende do outro, e quase todo o tempo é espera pelo provedor.
    const cases = options.cases.map(async (caso) => {
      const done: CoverageRun[] = [];
      for (let n = 1; n <= options.vezes && !options.signal.aborted; n++) {
        log(`${agent} · ${caso}: cobertura ${n} de ${options.vezes}…`);
        done.push(await runCase({ ...options, agent }, agents, caso, n));
      }
      return done;
    });
    runs.push(...(await Promise.all(cases)).flat());
  }
  const { report, passed } = coverageReport(options, runs);
  mkdirSync(options.reports, { recursive: true });
  const path = join(options.reports, `${options.date}-cobertura.md`);
  writeFileSync(path, report);
  return { path, report, runs, passed };
}

async function runCase(options: CoverageEvalOptions & StageOptions, agents: Record<ProviderId, AgentPort>, caso: string, n: number): Promise<CoverageRun> {
  const started = Date.now();
  const run: CoverageRun = { agent: options.agent, caso, n, score: null, gaps: [], error: null, seconds: 0 };
  const tmp = mkdtempSync(join(tmpdir(), 'lintel-eval-'));
  const db = openDatabase(':memory:');
  const artifacts = { files: new FsArtifactFiles() };
  try {
    const project = join(tmp, 'projeto');
    // `arquitetura`: sem a ata de referência, que entregaria o que falta.
    await createProject(project, join(options.dataset, caso), 'arquitetura');
    const { source, removed } = prune(readFileSync(join(options.requirements, `${caso}.yaml`), 'utf8'));
    if (!removed.length) throw new Error('Nenhum requisito do caso cita uma fala só dele.');
    mkdirSync(join(project, 'requisitos'), { recursive: true });
    writeFileSync(join(project, 'requisitos', 'requisitos.yaml'), source);
    await refreshRequirements(artifacts, project);
    await new GitRepo(project).commitAll('eval: requisitos podados');
    db.prepare('INSERT INTO projects (id, name, dir, created_at) VALUES (?, ?, ?, ?)').run(PROJECT_ID, 'Eval', project, options.date);

    await runStage(workflowDeps(options, agents, db, project), options, 'requisitos', 'Procure as falas que nenhum requisito atende.', 'cobertura');
    const view = await loadCoverage(artifacts, project);
    const segments = await artifacts.files.meetingSegments(project);
    if (!view.searched) throw new Error('O agente não escreveu requisitos/cobertura.yaml.');
    run.gaps = view.gaps;
    run.score = scoreCoverage(removed, view.gaps, new Map([...segments].map(([id, list]) => [id, list.map((s) => s.clock)])), view.problems);
    const documents = join(options.reports, `${options.date}-cobertura`);
    mkdirSync(documents, { recursive: true });
    const written = join(project, 'requisitos', 'cobertura.yaml');
    if (existsSync(written)) copyFileSync(written, join(documents, `${options.agent}-${caso}-${n}.yaml`));
  } catch (error) {
    run.error = error instanceof Error ? error.message : String(error);
  } finally {
    db.close();
    rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
  run.seconds = (Date.now() - started) / 1000;
  return run;
}

function coverageReport(options: CoverageEvalOptions, runs: CoverageRun[]): { report: string; passed: boolean } {
  const percent = (part: number, total: number) => (total ? `${Math.round((part / total) * 100)}%` : '–');
  const lines = [
    '# Eval: falas sem requisito',
    '',
    `Gerado por \`npm run eval -- --etapa cobertura --agente ${options.agents.join(',')} --vezes ${options.vezes}\` em ${options.date}.`,
    `Modelo: ${options.model ?? 'o padrão do CLI de cada agente'}. Sem juiz: tudo é conferido por código.`,
    '',
    '## Resultado',
    '',
    '| Agente | Caso | Execução | Removidos | Achados | Na fala exata | Falas na lista | Acerto por acaso | Tempo |',
    '|---|---|---|---|---|---|---|---|---|',
  ];
  let passed = runs.length > 0;
  for (const run of runs) {
    const s = run.score;
    const cells = s
      ? [s.results.length, s.results.filter((r) => r.match).length, s.results.filter((r) => r.match === 'exata').length, s.listed, `${Math.round(s.chance * 100)}%`]
      : ['–', '**erro**', '–', '–', '–'];
    lines.push(`| ${[run.agent, run.caso, run.n, ...cells, `${Math.round(run.seconds)} s`].join(' | ')} |`);
  }
  lines.push('');
  for (const agent of options.agents) {
    const own = runs.filter((r) => r.agent === agent);
    const results = own.flatMap((r) => r.score?.results ?? []);
    const found = results.filter((r) => r.match).length;
    const exact = results.filter((r) => r.match === 'exata').length;
    const ok = results.length > 0 && found / results.length >= FOUND_LIMIT && own.every((r) => !r.error && !r.score?.problems.length);
    passed &&= ok;
    lines.push(`**${agent}:** achou ${found} de ${results.length} (${percent(found, results.length)}), ${exact} na fala exata (${percent(exact, results.length)}). Meta: ${FOUND_LIMIT * 100}%. ${ok ? 'Passa.' : '**Não passa.**'}`);
  }
  lines.push(
    '',
    `De cada caso saem ${REMOVED_PER_CASE} itens, espaçados pela reunião, entre os que são os únicos a citar a fala deles; saem junto as perguntas em aberto sobre eles.`,
    'Achado é a lista ter a fala de origem do item ou a vizinha imediata. "Acerto por acaso" é a fração das falas da reunião que contaria como achada com a mesma lista.',
    '',
    '## Item por item',
  );
  for (const run of runs) {
    lines.push('', `### ${run.agent} · ${run.caso}, execução ${run.n}`, '');
    if (run.error) lines.push(`- Erro: ${run.error.replace(/\s+/g, ' ')}`);
    for (const { removed, match, request } of run.score?.results ?? [])
      lines.push(`- ${match ? `achado (${match})` : '**não achado**'}: ${removed.id}, ${removed.time}, ${removed.text}${request ? ` → ${request}` : ''}`);
    for (const problem of run.score?.problems ?? []) lines.push(`- Checagem: ${problem}`);
    if (run.score?.results.some((r) => !r.match)) lines.push('', 'A lista toda:', '', ...run.gaps.map((g) => `- ${g.time}: ${g.request}`));
  }
  return { report: `${lines.join('\n')}\n`, passed };
}

function seconds(clock: string): number {
  return clock.split(':').reduce((total, part) => total * 60 + Number(part), 0);
}
