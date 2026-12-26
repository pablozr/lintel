import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ProviderId } from '../src/shared/contracts';
import type { AgentPort } from '../src/main/modules/workflow';
import { openDatabase } from '../src/main/platform/db';
import type { AnyEvalStage } from './lib/checklist';
import { createProject, PROJECT_ID, workflowDeps, type StageOptions } from './lib/project';

export interface EvalOptions extends Omit<StageOptions, 'agent'> {
  reports: string;
  agents: ProviderId[];
  vezes: number;
  date: string;
}

export interface CaseOptions extends EvalOptions {
  dataset: string;
  cases: string[];
}

// Os relatórios antigos têm apenas arquivos planos. Não usar um deles se houver uma pasta por agente.
export function requirementsPath(folder: string, agent: ProviderId, caso: string): string {
  const scoped = existsSync(folder) && readdirSync(folder, { withFileTypes: true }).some((entry) => entry.isDirectory());
  return join(folder, scoped ? agent : '', caso + '.yaml');
}

export function seconds(clock: string): number {
  return clock.split(':').reduce((total, part) => total * 60 + Number(part), 0);
}

export async function withProject<T>(
  options: StageOptions & { date: string },
  agents: Record<ProviderId, AgentPort>,
  caseDir: string,
  stage: AnyEvalStage,
  work: (project: string, workflow: ReturnType<typeof workflowDeps>, tmp: string, meeting: string) => Promise<T>,
): Promise<T> {
  const tmp = mkdtempSync(join(tmpdir(), 'lintel-eval-'));
  try {
    const db = openDatabase(':memory:');
    try {
      options.signal.throwIfAborted();
      const project = join(tmp, 'projeto');
      const meeting = await createProject(project, caseDir, stage);
      db.prepare('INSERT INTO projects (id, name, dir, created_at) VALUES (?, ?, ?, ?)').run(PROJECT_ID, 'Eval', project, options.date);
      options.signal.throwIfAborted();
      return await work(project, workflowDeps(options, agents, db, project), tmp, meeting);
    } finally {
      db.close();
    }
  } finally {
    rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}

// Agentes em sequência, casos em paralelo e repetições em ordem dentro de cada caso.
export async function repeatCases<C extends string, T>(
  options: EvalOptions,
  cases: readonly C[],
  run: (agent: ProviderId, caso: C, n: number) => Promise<T>,
): Promise<T[]> {
  const runs: T[] = [];
  for (const agent of options.agents) {
    if (options.signal.aborted) break;
    const groups = await Promise.all(cases.map(async (caso) => {
      const group: T[] = [];
      for (let n = 1; n <= options.vezes && !options.signal.aborted; n++) group.push(await run(agent, caso, n));
      return group;
    }));
    runs.push(...groups.flat());
  }
  return runs;
}

export function saveReport(options: EvalOptions, name: string, report: string, passed: boolean, count: number, cases: number) {
  const expected = options.agents.length * cases * options.vezes;
  const complete = !options.signal.aborted && expected > 0 && count === expected;
  if (!complete) report += '\n**Não passa. Avaliação incompleta ou interrompida (' + count + ' de ' + expected + ' execuções).**\n';
  mkdirSync(options.reports, { recursive: true });
  const path = join(options.reports, name + '.md');
  writeFileSync(path, report);
  return { path, report, passed: complete && passed };
}
