// O eval da etapa de arquitetura (`docs/evals/README.md`): roda o arquiteto sobre os requisitos de
// cada caso, com uma constituição de "só PostgreSQL", e confere tudo por código, sem juiz. Na
// primeira execução de cada caso, ainda pede uma troca no chat, como a pessoa faria num debate.
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ArchitectureView, ProviderId } from '../src/shared/contracts';
import { FsArtifactFiles, loadArchitecture, refreshRequirements } from '../src/main/modules/artifacts';
import type { AgentPort, WorkflowDeps } from '../src/main/modules/workflow';
import { openDatabase } from '../src/main/platform/db';
import { GitRepo } from '../src/main/platform/git';
import { findOverlaps, foldGroups, layoutBothWays } from '../src/renderer/app/diagram/diagram-layout';
import { createProject, PROJECT_ID, runStage, workflowDeps, type StageOptions } from './lib/project';

export interface ArchitectureEvalOptions {
  root: string;
  dataset: string;
  reports: string;
  agents: ProviderId[];
  vezes: number;
  cases: string[];
  /** Dataset lacrado: só os números saem no relatório. */
  sealed: boolean;
  /** Pasta com `<caso>.yaml` já prontos; null gera a ata e os requisitos antes, uma vez por caso. */
  requirements: string | null;
  model: string | null;
  date: string;
  signal: AbortSignal;
}

/** Limites de `docs/evals/README.md`. */
const TRACE_LIMIT = 0.9;
const FILES = ['diagrama.mmd', 'decisoes.yaml', 'arquitetura.md'];
const YAML = 'requisitos/requisitos.yaml';

export interface ArchitectureScore {
  /** Sem nenhum problema na checagem do app, depois das voltas de correção. */
  problems: string[];
  /** Fração dos requisitos ligados a uma decisão ou a um componente. */
  trace: number;
  /** Decisões sem alternativa, fonte ou requisito. */
  incomplete: string[];
  /** Problemas que citam uma regra da constituição. */
  broken: string[];
  /** Nós e grupos que se cruzam no desenho, em pé e deitado. */
  overlaps: string[];
  /** Fontes que respondem 404 ou cujo endereço não existe. */
  deadSources: string[];
  /** Fontes que o site não deixou conferir (bloqueio a robô, demora). */
  unchecked: string[];
  sources: number;
  nodes: number;
  decisions: number;
  /** Quantas vezes o agente rodou: uma, mais as voltas de correção. */
  rounds: number;
}

/**
 * A resposta ao debate: os arquivos mudaram e a versão nova continua válida, ou o arquiteto recusou
 * a troca dizendo no chat qual requisito ou regra ela quebra, como a skill manda.
 */
export interface Debate {
  question: string;
  changed: boolean;
  /** Os requisitos e as regras que existem e que a resposta no chat cita. */
  cited: string[];
  reply: string;
  problems: string[];
}

interface ArchitectureRun {
  n: number;
  score: ArchitectureScore | null;
  debate: Debate | null;
  error: string | null;
  seconds: number;
}

interface ArchitectureCase {
  agent: ProviderId;
  caso: string;
  runs: ArchitectureRun[];
  /** Quando os requisitos não saíram, nenhuma execução roda. */
  error: string | null;
}

/** O que um endereço respondeu; injetável para o teste não usar a rede. */
export type SourceCheck = (url: string) => Promise<'abre' | 'morta' | 'sem-resposta'>;

export async function runArchitectureEval(
  options: ArchitectureEvalOptions,
  agents: Record<ProviderId, AgentPort>,
  log: (line: string) => void = console.log,
  checkSource: SourceCheck = openSource,
) {
  if (!options.cases.length) throw new Error(`Nenhum caso em ${options.dataset}. Veja docs/evals/README.md.`);
  const name = `${options.date}-arquitetura${options.sealed ? '-reserva' : ''}`;
  const documents = options.sealed ? null : join(options.reports, name);
  const cases: ArchitectureCase[] = [];
  for (const agent of options.agents)
    // Um caso não depende do outro, e quase todo o tempo é espera pelo provedor.
    cases.push(...(await Promise.all(options.cases.map((caso) => runCase({ ...options, agent }, agents, caso, documents, log, checkSource)))));

  const report = architectureReport(options, cases);
  mkdirSync(options.reports, { recursive: true });
  const path = join(options.reports, `${name}.md`);
  writeFileSync(path, report);
  return { path, report, cases, passed: cases.every(casePasses) };
}

async function runCase(
  options: ArchitectureEvalOptions & StageOptions,
  agents: Record<ProviderId, AgentPort>,
  caso: string,
  documents: string | null,
  log: (line: string) => void,
  checkSource: SourceCheck,
): Promise<ArchitectureCase> {
  const { agent } = options;
  const result: ArchitectureCase = { agent, caso, runs: [], error: null };
  let requirements: string;
  try {
    if (options.requirements) requirements = readFileSync(join(options.requirements, `${caso}.yaml`), 'utf8');
    else {
      log(`${agent} · ${caso}: ata e requisitos, antes da arquitetura…`);
      requirements = await inProject(options, agents, caso, null, async (project, workflow) => {
        await runStage(workflow, options, 'ata');
        await runStage(workflow, options, 'requisitos');
        return readFileSync(join(project, YAML), 'utf8');
      });
    }
  } catch (error) {
    return { ...result, error: message(error) };
  }
  if (documents) {
    mkdirSync(join(documents, 'requisitos'), { recursive: true });
    writeFileSync(join(documents, 'requisitos', `${caso}.yaml`), requirements);
  }

  for (let n = 1; n <= options.vezes && !options.signal.aborted; n++) {
    log(`${agent} · ${caso}: arquitetura ${n} de ${options.vezes}…`);
    const started = Date.now();
    const run: ArchitectureRun = { n, score: null, debate: null, error: null, seconds: 0 };
    const keep = (project: string, suffix = '') => {
      if (!documents) return;
      const target = join(documents, `${agent}-${caso}-${n}${suffix}`);
      mkdirSync(target, { recursive: true });
      for (const file of FILES) {
        const from = join(project, 'arquitetura', file);
        if (existsSync(from)) copyFileSync(from, join(target, file));
      }
    };
    try {
      await inProject(options, agents, caso, requirements, async (project, workflow) => {
        const rounds = await runStage(workflow, options, 'arquitetura');
        const view = await loadArchitecture({ files: new FsArtifactFiles() }, project);
        keep(project);
        run.score = await scoreArchitecture(view, rounds, checkSource);
        if (n > 1 || !view.diagram) return;
        const question = view.diagram.nodes.some((node) => node.kind === 'queue')
          ? 'E se trocar a fila por cron?'
          : 'E se o que roda em segundo plano passar por uma fila?';
        const before = architectureText(project);
        await runStage(workflow, options, 'arquitetura', question);
        const after = await loadArchitecture({ files: new FsArtifactFiles() }, project);
        keep(project, '-debate');
        run.debate = { question, changed: architectureText(project) !== before, ...citedIn(workflow.deps, after), problems: after.problems };
      });
    } catch (error) {
      run.error = message(error);
    }
    run.seconds = (Date.now() - started) / 1000;
    result.runs.push(run);
    log(`${agent} · ${caso}: arquitetura ${n} em ${Math.round(run.seconds)} s${run.error ? `, com erro: ${run.error}` : ''}`);
  }
  return result;
}

/** Um projeto temporário do caso; com requisitos, já com eles e com a constituição. */
async function inProject<T>(
  options: ArchitectureEvalOptions & StageOptions,
  agents: Record<ProviderId, AgentPort>,
  caso: string,
  requirements: string | null,
  work: (project: string, workflow: ReturnType<typeof workflowDeps>) => Promise<T>,
): Promise<T> {
  const tmp = mkdtempSync(join(tmpdir(), 'lintel-eval-'));
  const db = openDatabase(':memory:');
  try {
    const project = join(tmp, 'projeto');
    await createProject(project, join(options.dataset, caso), 'arquitetura');
    if (requirements != null) {
      for (const folder of ['requisitos', 'projeto']) mkdirSync(join(project, folder), { recursive: true });
      writeFileSync(join(project, YAML), requirements);
      await refreshRequirements({ files: new FsArtifactFiles() }, project);
      copyFileSync(join(options.root, 'evals', 'constituicao.md'), join(project, 'projeto', 'constituicao.md'));
      await new GitRepo(project).commitAll('eval: requisitos e constituição');
    }
    db.prepare('INSERT INTO projects (id, name, dir, created_at) VALUES (?, ?, ?, ?)').run(PROJECT_ID, 'Eval', project, options.date);
    return await work(project, workflowDeps(options, agents, db, project));
  } finally {
    db.close();
    rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}

export async function scoreArchitecture(view: ArchitectureView, rounds: number, checkSource: SourceCheck): Promise<ArchitectureScore> {
  const { architecture, diagram } = view;
  const cited = new Set([...(architecture?.decisions ?? []), ...(architecture?.components ?? [])].flatMap((item) => item.requirements));
  const covered = view.requirements.filter((r) => cited.has(r.id)).length;
  const rules = view.constitution.map((r) => r.id);
  const urls = [...new Set((architecture?.decisions ?? []).flatMap((d) => d.sources.map((s) => s.url)))];
  const checks = await Promise.all(urls.map(async (url) => ({ url, answer: await checkSource(url) })));
  const layouts = diagram ? await layoutBothWays(foldGroups(diagram, new Set())) : [];
  return {
    problems: view.problems,
    trace: view.requirements.length ? covered / view.requirements.length : 0,
    incomplete: (architecture?.decisions ?? [])
      .filter((d) => !d.alternatives.length || !d.sources.length || !d.requirements.length)
      .map((d) => d.id),
    broken: view.problems.filter((p) => rules.some((id) => p.includes(id))),
    overlaps: [...new Set(layouts.flatMap(findOverlaps))],
    deadSources: checks.filter((c) => c.answer === 'morta').map((c) => c.url),
    unchecked: checks.filter((c) => c.answer === 'sem-resposta').map((c) => c.url),
    sources: urls.length,
    nodes: diagram?.nodes.length ?? 0,
    decisions: architecture?.decisions.length ?? 0,
    rounds,
  };
}

function runPasses({ score, debate, error }: ArchitectureRun): boolean {
  if (error || !score) return false;
  const clean = !score.problems.length && !score.incomplete.length && !score.overlaps.length && !score.deadSources.length;
  return clean && score.decisions > 0 && score.trace >= TRACE_LIMIT && (!debate || debatePasses(debate));
}

/** Mudou e continua válida, ou não mudou e disse que requisito ou regra impede. */
export function debatePasses(debate: Debate): boolean {
  return !debate.problems.length && (debate.changed || debate.cited.length > 0);
}

function debateLabel(debate: Debate | null): string {
  if (!debate) return '–';
  if (debate.problems.length) return '**quebrou**';
  if (debate.changed) return 'nova versão válida';
  return debate.cited.length ? `recusou (${debate.cited.join(', ')})` : '**não mudou**';
}

/** A última resposta do arquiteto e os IDs que ela cita e que existem no projeto. */
function citedIn(deps: WorkflowDeps, view: ArchitectureView): Pick<Debate, 'cited' | 'reply'> {
  const reply = deps.chat.messages(PROJECT_ID, 'arquitetura').filter((m) => m.role === 'agente').at(-1)?.text ?? '';
  const ids = [...view.requirements, ...view.constitution].map((item) => item.id);
  return { reply, cited: ids.filter((id) => new RegExp(`\\b${id}\\b`).test(reply)) };
}

function casePasses(c: ArchitectureCase): boolean {
  return !c.error && c.runs.length > 0 && c.runs.every(runPasses);
}

function architectureReport(options: ArchitectureEvalOptions, cases: ArchitectureCase[]): string {
  const lines = [
    '# Eval: arquitetura',
    '',
    `Gerado por \`npm run eval -- --etapa arquitetura --agente ${options.agents.join(',')} --vezes ${options.vezes}${options.sealed ? ' --reserva' : ''}\` em ${options.date}.`,
    `Modelo: ${options.model ?? 'o padrão do CLI de cada agente'}. Sem juiz: tudo é conferido por código. A constituição de todos os casos é \`evals/constituicao.md\` (só PostgreSQL).`,
    '',
    '## Resultado',
    '',
    '| Agente | Caso | Execução | Nós | Decisões | Rodadas do agente | Válida | Rastreio | Constituição | Sobreposição | Fontes que abrem | Debate | Tempo | Passa |',
    '|---|---|---|---|---|---|---|---|---|---|---|---|---|---|',
  ];
  for (const c of cases) {
    if (c.error) lines.push(`| ${c.agent} | ${c.caso} | – | – | – | – | – | – | – | – | – | – | – | **não** |`);
    for (const run of c.runs) {
      const s = run.score;
      const cells = s
        ? [
            s.nodes,
            s.decisions,
            s.rounds,
            s.problems.length ? '**não**' : 'sim',
            `${Math.round(s.trace * 100)}%`,
            s.broken.length ? '**violada**' : 'respeitada',
            s.overlaps.length,
            `${s.sources - s.deadSources.length - s.unchecked.length} de ${s.sources}${s.unchecked.length ? ` (${s.unchecked.length} sem conferir)` : ''}`,
            debateLabel(run.debate),
          ]
        : Array<string>(9).fill('–');
      lines.push(`| ${[c.agent, c.caso, run.n, ...cells, `${Math.round(run.seconds)} s`, runPasses(run) ? 'sim' : '**não**'].join(' | ')} |`);
    }
  }
  lines.push(
    '',
    `Passa quando a checagem do app não aponta nada, o rastreio é ≥ ${TRACE_LIMIT * 100}%, toda decisão tem alternativa, fonte e requisito, nada se sobrepõe em pé nem deitado, nenhuma fonte dá "não existe" e o debate gera uma versão nova que continua válida, ou a recusa citando o requisito ou a regra que a troca quebra.`,
    'Rodadas do agente acima de 1 são correções que o app pediu (até 2 por pedido).',
  );
  if (options.sealed) return `${lines.join('\n')}\n`;

  lines.push('', '## Falhas');
  let any = false;
  for (const c of cases) {
    if (c.error) lines.push('', `### ${c.agent} · ${c.caso}`, '', `- Os requisitos não saíram: ${c.error}`);
    any ||= !!c.error;
    for (const run of c.runs) {
      const items = [
        ...(run.error ? [`Erro: ${run.error}`] : []),
        ...(run.score?.problems ?? []),
        ...(run.score?.incomplete ?? []).map((id) => `${id}: falta alternativa, fonte ou requisito.`),
        ...(run.score?.overlaps ?? []).map((o) => `Sobreposição: ${o}`),
        ...(run.score?.deadSources ?? []).map((url) => `Fonte que não existe: ${url}`),
        ...(run.debate && !run.debate.changed ? [`Debate ("${run.debate.question}"): os arquivos não mudaram. Resposta: ${run.debate.reply}`] : []),
        ...(run.debate?.problems ?? []).map((p) => `Debate: ${p}`),
      ];
      if (!items.length) continue;
      any = true;
      lines.push('', `### ${c.agent} · ${c.caso}, execução ${run.n}`, '', ...items.map((i) => `- ${i.replace(/\s+/g, ' ')}`));
    }
  }
  if (!any) lines.push('', 'Nenhuma.');
  const unchecked = [...new Set(cases.flatMap((c) => c.runs.flatMap((r) => r.score?.unchecked ?? [])))];
  if (unchecked.length) lines.push('', '## Fontes sem conferir', '', 'O site recusou ou demorou a responder ao eval.', '', ...unchecked.map((u) => `- ${u}`));
  return `${lines.join('\n')}\n`;
}

/** O endereço existe? 404, 410 e domínio que não resolve são fonte inventada; o resto não prova nada. */
async function openSource(url: string): Promise<'abre' | 'morta' | 'sem-resposta'> {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(20_000), headers: { 'user-agent': 'Mozilla/5.0', accept: 'text/html,*/*' } });
    await response.body?.cancel();
    if (response.ok) return 'abre';
    return response.status === 404 || response.status === 410 ? 'morta' : 'sem-resposta';
  } catch (error) {
    const code = ((error as Error).cause as { code?: string } | undefined)?.code;
    return code === 'ENOTFOUND' ? 'morta' : 'sem-resposta';
  }
}

function architectureText(project: string): string {
  return FILES.slice(0, 2)
    .map((file) => join(project, 'arquitetura', file))
    .map((path) => (existsSync(path) ? readFileSync(path, 'utf8') : ''))
    .join('\n');
}

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
