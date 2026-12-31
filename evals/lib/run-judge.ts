// O juiz por IA: outra sessão, numa pasta só dele, sem a transcrição nem a conversa da geração (ADR-0014).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { SkillFiles, type AgentPort } from '../../src/main/modules/workflow';
import { GitRepo } from '../../src/main/platform/git';
import { JUDGE_FILES } from './judge';

export interface JudgeRun {
  root: string;
  /** A pasta da skill do juiz em `evals/`. */
  skill: string;
  /** A pasta de trabalho, criada aqui. */
  dir: string;
  /** Nome e conteúdo de cada arquivo que o juiz lê. */
  files: Record<string, string>;
  prompt: string;
  model: string | null;
  signal: AbortSignal;
}

/** Devolve o JSON das notas: o `veredito.json` ou, sem ele, o texto da resposta. */
export async function runJudge(agent: AgentPort, { root, dir, files, prompt, model, signal, ...run }: JudgeRun): Promise<string> {
  const skill = new SkillFiles(join(root, 'evals')).get(run.skill);
  if (!skill) throw new Error(`Falta evals/${run.skill}/SKILL.md.`);
  mkdirSync(dir, { recursive: true });
  for (const [name, content] of Object.entries(files)) writeFileSync(join(dir, name), content);
  // O Codex recusa trabalhar fora de um repositório git.
  await new GitRepo(dir).init();
  let text = '';
  let finished = false;
  const events = agent.run({ cwd: dir, prompt, skill, scope: [JUDGE_FILES.verdicts], resume: null, loadSkill: true, model, effort: null, signal });
  for await (const event of events) {
    if (event.type === 'fim') finished = true;
    else if (event.type === 'texto') text += event.text;
    else if (event.type === 'erro') throw new Error(`Juiz (${agent.provider}): ${event.message}`);
  }
  signal.throwIfAborted();
  if (!finished) throw new Error('O juiz interrompeu a resposta antes de terminar.');
  const file = join(dir, JUDGE_FILES.verdicts);
  return existsSync(file) ? readFileSync(file, 'utf8') : text;
}
