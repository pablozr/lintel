// O eval da etapa de roadmap (`docs/evals/README.md`): roda as skills `adr` e `roadmap` sobre as saídas
// de uma rodada do eval da arquitetura, no modo que o app sugere, e confere tudo por código, sem juiz.
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ProviderId, RoadmapMode, RoadmapView } from '../src/shared/contracts';
import { FsArtifactFiles, loadArchitecture, loadRoadmap, refreshStage } from '../src/main/modules/artifacts';
import type { AgentPort } from '../src/main/modules/workflow';
import { openDatabase } from '../src/main/platform/db';
import { GitRepo } from '../src/main/platform/git';
import { createProject, PROJECT_ID, runStage, workflowDeps } from './lib/project';

export interface RoadmapEvalOptions {
  root: string;
  dataset: string;
  reports: string;
  agents: ProviderId[];
  vezes: number;
  cases: string[];
  /** A pasta de uma rodada da arquitetura: `requisitos/<caso>.yaml` e `<agente>-<caso>-<n>/`. */
  architecture: string;
  model: string | null;
  date: string;
  signal: AbortSignal;
}

export interface RoadmapScore {
  mode: RoadmapMode | null;
  /** O modo que o app sugeriu e o pedido levou. */
  asked: RoadmapMode;
  /** O que a checagem do app acha, depois das voltas de correção. */
  problems: string[];
  /** Requisitos que nenhuma fase entrega. */
  missing: string[];
  requirements: number;
  adrs: number;
  /** ADRs que valem e chegam a pelo menos uma fala da reunião. */
  spoken: number;
  phases: number;
  /** Fases sem critério de pronto, ou com critério sem dizer como verificar. */
  unverifiable: number[];
  tasks: number;
  /** Quantas vezes algum agente rodou: duas (`adr` e `roadmap`), mais as voltas de correção. */
  rounds: number;
}

interface RoadmapRun {
  agent: ProviderId;
  caso: string;
  n: number;
  score: RoadmapScore | null;
  error: string | null;
  seconds: number;
}

export async function runRoadmapEval(options: RoadmapEvalOptions, agents: Record<ProviderId, AgentPort>, log: (line: string) => void = console.log) {
  if (!options.cases.length) throw new Error(`Nenhum caso em ${options.dataset}. Veja docs/evals/README.md.`);
  const name = `${options.date}-roadmap`;
  const runs: RoadmapRun[] = [];
  for (const agent of options.agents)
    // Os casos não dependem um do outro, e quase todo o tempo é espera pelo provedor.
    runs.push(
      ...(
        await Promise.all(
          options.cases.map(async (caso) => {
            const list: RoadmapRun[] = [];
            for (let n = 1; n <= options.vezes && !options.signal.aborted; n++) {
              log(`${agent} · ${caso}: roadmap ${n} de ${options.vezes}…`);
              const run = await runOnce(options, agents, agent, caso, n, join(options.reports, name, `${agent}-${caso}-${n}`));
              log(`${agent} · ${caso}: roadmap ${n} em ${Math.round(run.seconds)} s${run.error ? `, com erro: ${run.error}` : ''}`);
              list.push(run);
            }
            return list;
          }),
        )
      ).flat(),
    );
  const report = roadmapReport(options, runs);
  mkdirSync(options.reports, { recursive: true });
  const path = join(options.reports, `${name}.md`);
  writeFileSync(path, report);
  return { path, report, runs, passed: runs.length > 0 && runs.every(runPasses) };
}

async function runOnce(
  options: RoadmapEvalOptions,
  agents: Record<ProviderId, AgentPort>,
  agent: ProviderId,
  caso: string,
  n: number,
  target: string,
): Promise<RoadmapRun> {
  const started = Date.now();
  const run: RoadmapRun = { agent, caso, n, score: null, error: null, seconds: 0 };
  const tmp = mkdtempSync(join(tmpdir(), 'lintel-eval-'));
  const db = openDatabase(':memory:');
  try {
    const project = join(tmp, 'projeto');
    await createProject(project, join(options.dataset, caso), 'roadmap');
    await previousStages(options, agent, caso, n, project);
    db.prepare('INSERT INTO projects (id, name, dir, created_at) VALUES (?, ?, ?, ?)').run(PROJECT_ID, 'Eval', project, options.date);
    const files = { files: new FsArtifactFiles() };
    const asked = (await loadRoadmap(files, project)).suggestion?.mode;
    if (!asked) throw new Error('Os requisitos ou a arquitetura de entrada não puderam ser lidos.');
    const rounds = await runStage(workflowDeps({ ...options, agent }, agents, db, project), { ...options, agent }, 'roadmap', roadmapRequest(asked));
    const view = await loadRoadmap(files, project);
    for (const path of ['adr', 'roadmap', 'AGENTS.md']) if (existsSync(join(project, path))) cpSync(join(project, path), join(target, path), { recursive: true });
    const { requirements } = await loadArchitecture(files, project);
    run.score = scoreRoadmap(view, requirements.map((r) => r.id), asked, rounds);
  } catch (error) {
    run.error = error instanceof Error ? error.message : String(error);
  } finally {
    db.close();
    rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
  return { ...run, seconds: (Date.now() - started) / 1000 };
}

/** O pedido que o botão da etapa manda. */
function roadmapRequest(mode: RoadmapMode): string {
  return `Escreva as ADRs e o roadmap no modo ${mode === 'rapido' ? 'rápido' : 'completo'}.`;
}

/** Os requisitos, a constituição e a arquitetura daquela execução, com os `.md` que o app gera. */
async function previousStages(options: RoadmapEvalOptions, agent: ProviderId, caso: string, n: number, project: string): Promise<void> {
  const requirements = join(options.architecture, 'requisitos', `${caso}.yaml`);
  const architecture = join(options.architecture, `${agent}-${caso}-${n}`);
  for (const path of [requirements, architecture]) if (!existsSync(path)) throw new Error(`Falta ${path}. Rode antes o eval da arquitetura.`);
  mkdirSync(join(project, 'requisitos'), { recursive: true });
  mkdirSync(join(project, 'projeto'), { recursive: true });
  writeFileSync(join(project, 'requisitos', 'requisitos.yaml'), readFileSync(requirements));
  cpSync(architecture, join(project, 'arquitetura'), { recursive: true });
  cpSync(join(options.root, 'evals', 'constituicao.md'), join(project, 'projeto', 'constituicao.md'));
  await refreshStage({ files: new FsArtifactFiles() }, 'requisitos', project, 'requisitos');
  await new GitRepo(project).commitAll('eval: requisitos e arquitetura');
}

export function scoreRoadmap(view: RoadmapView, requirements: readonly string[], asked: RoadmapMode, rounds: number): RoadmapScore {
  const delivered = new Set(view.phases.flatMap((p) => p.requirements));
  const valid = view.adrs.filter((a) => a.state !== 'substituida');
  return {
    mode: view.mode,
    asked,
    problems: view.problems,
    missing: requirements.filter((id) => !delivered.has(id)),
    requirements: requirements.length,
    adrs: valid.length,
    spoken: valid.filter((a) => a.origins.some((o) => o.speech)).length,
    phases: view.phases.length,
    unverifiable: view.phases.filter((p) => !p.done.length || p.done.some((d) => !d.criterion.trim() || !d.check.trim())).map((p) => p.number),
    tasks: view.phases.flatMap((p) => p.waves.flat()).length,
    rounds,
  };
}

function runPasses({ score: s, error }: RoadmapRun): boolean {
  return !error && !!s && !s.problems.length && !s.missing.length && !s.unverifiable.length && s.adrs > 0 && s.phases > 0 && s.mode === s.asked;
}

function roadmapReport(options: RoadmapEvalOptions, runs: RoadmapRun[]): string {
  const lines = [
    '# Eval: roadmap',
    '',
    `Gerado por \`npm run eval -- --etapa roadmap --agente ${options.agents.join(',')} --vezes ${options.vezes}\` em ${options.date}, sobre as saídas do eval da arquitetura.`,
    `Modelo: ${options.model ?? 'o padrão do CLI de cada agente'}. Sem juiz: tudo é conferido por código.`,
    '',
    '## Resultado',
    '',
    '| Agente | Caso | Execução | Modo | ADRs | Com fala | Fases | Tarefas | Rodadas do agente | Válido | Rastreio | Critérios verificáveis | Tempo | Passa |',
    '|---|---|---|---|---|---|---|---|---|---|---|---|---|---|',
  ];
  for (const run of runs) {
    const s = run.score;
    const cells = s
      ? [
          s.mode === s.asked ? s.mode : `**${s.mode}, pedido ${s.asked}**`,
          s.adrs,
          `${s.spoken} de ${s.adrs}`,
          s.phases,
          s.tasks,
          s.rounds,
          s.problems.length ? '**não**' : 'sim',
          // Para baixo: 100% só quando nenhum requisito falta.
          `${s.requirements ? Math.floor((100 * (s.requirements - s.missing.length)) / s.requirements) : 0}%`,
          `${s.phases - s.unverifiable.length} de ${s.phases} fases`,
        ]
      : Array<string>(9).fill('–');
    lines.push(`| ${[run.agent, run.caso, run.n, ...cells, `${Math.round(run.seconds)} s`, runPasses(run) ? 'sim' : '**não**'].join(' | ')} |`);
  }
  lines.push(
    '',
    'Passa quando a checagem do app não aponta nada, todo requisito está em alguma fase, toda fase tem critério de pronto com o modo de verificar e o modo é o pedido. "Com fala" são as ADRs que chegam a uma fala da reunião; as outras só têm requisitos inferidos, e isso não reprova.',
    'Rodadas do agente: uma da skill `adr` e uma da `roadmap`; acima de 2 são correções que o app pediu.',
    '',
    '## Falhas',
  );
  const failed = runs.filter((r) => !runPasses(r));
  for (const { agent, caso, n, score: s, error } of failed)
    lines.push(
      '',
      `### ${agent} · ${caso}, execução ${n}`,
      '',
      ...[
        ...(error ? [`Erro: ${error}`] : []),
        ...(s?.problems ?? []),
        ...(s?.missing ?? []).map((id) => `${id}: em nenhuma fase.`),
        ...(s?.unverifiable ?? []).map((p) => `Fase ${p}: sem critério verificável.`),
      ].map((i) => `- ${i.replace(/\s+/g, ' ')}`),
    );
  if (!failed.length) lines.push('', 'Nenhuma.');
  return `${lines.join('\n')}\n`;
}
