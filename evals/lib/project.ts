// O projeto temporário de um caso e a fila que roda as etapas nele, como o app faz.
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import { CONSENT_VERSION, type ProviderId, type WorkflowSettings } from '../../src/shared/contracts';
import { FsArtifactFiles, refreshStage } from '../../src/main/modules/artifacts';
import { MEETINGS_FOLDER, readTranscriptJson, transcriptFiles, transcriptMarkdown } from '../../src/main/modules/meetings';
import { GitCodeSource, GitRedactedCopy, GitWorkspace, runAgent, sendMessage, SkillFiles, SqliteChatStore, SqliteHunchStore, SqliteRedactionStore, TempCodeWorkspace, type AgentPort, type WorkflowDeps } from '../../src/main/modules/workflow';
import type { openDatabase } from '../../src/main/platform/db';
import { GitRepo } from '../../src/main/platform/git';
import type { AnyEvalStage } from './checklist';

/** O que uma etapa precisa saber da rodada: o agente avaliado, o modelo e de onde vêm as skills. */
export interface StageOptions {
  root: string;
  agent: ProviderId;
  model: string | null;
  /** Roda com os dados pessoais ocultos e estes nomes (ADR-0033). Sem ela, nada é oculto. */
  hiddenNames?: readonly string[] | null;
  signal: AbortSignal;
}

/** O pedido que a pessoa faria no chat de cada etapa (as sugestões do app). */
const REQUESTS: Record<AnyEvalStage, string> = {
  ata: 'Gere a ata da última reunião',
  requisitos: 'Gere os requisitos a partir da ata',
  arquitetura: 'Proponha a arquitetura a partir dos requisitos',
  roadmap: 'Escreva as ADRs e o roadmap',
};
const SKILLS: Record<AnyEvalStage, string> = { ata: 'ata', requisitos: 'requisitos', arquitetura: 'arquiteto', roadmap: 'adr' };

/** Reunião sem `reuniao` no `meta.yaml` do caso ganha este id. */
const DEFAULT_MEETING = '2026-01-05-1000';
export const PROJECT_ID = 'eval';

/** O projeto do caso, com a transcrição de referência no lugar da do Whisper. Devolve o id da reunião. */
export async function createProject(project: string, caseDir: string, stage: AnyEvalStage): Promise<string> {
  const meta = existsSync(join(caseDir, 'meta.yaml')) ? (parse(readFileSync(join(caseDir, 'meta.yaml'), 'utf8')) as Record<string, unknown> | null) : null;
  const meeting = typeof meta?.['reuniao'] === 'string' ? meta['reuniao'] : DEFAULT_MEETING;
  const reference = join(caseDir, 'transcricao-ref.json');
  if (!existsSync(reference)) throw new Error('O caso não tem transcricao-ref.json.');
  const json = readFileSync(reference, 'utf8');
  const transcript = readTranscriptJson(json);
  if (!transcript) throw new Error('O transcricao-ref.json não é uma transcrição do Lintel.');

  const meetingDir = join(project, MEETINGS_FOLDER, meeting);
  mkdirSync(meetingDir, { recursive: true });
  writeFileSync(join(meetingDir, transcriptFiles.json), json);
  writeFileSync(join(meetingDir, transcriptFiles.markdown), transcriptMarkdown(meeting, transcript));
  if (existsSync(join(caseDir, 'notas.md'))) copyFileSync(join(caseDir, 'notas.md'), join(meetingDir, 'notas.md'));
  if (stage === 'requisitos' && existsSync(join(caseDir, 'ata-ref.md'))) {
    mkdirSync(join(project, 'ata'), { recursive: true });
    copyFileSync(join(caseDir, 'ata-ref.md'), join(project, 'ata', `${meeting}.md`));
  }
  writeFileSync(join(project, 'projeto.yaml'), `id: ${PROJECT_ID}\nnome: Eval\n`);
  const repo = new GitRepo(project);
  await repo.init();
  await repo.commitAll('eval: caso');
  return meeting;
}

/** As dependências do workflow como o container monta, com a fila na memória e o aviso de dados aceito. */
export function workflowDeps(options: StageOptions, agents: Record<ProviderId, AgentPort>, db: ReturnType<typeof openDatabase>, project: string) {
  const queue: string[] = [];
  const artifacts = { files: new FsArtifactFiles() };
  const accepted = { acceptedAt: new Date().toISOString(), version: CONSENT_VERSION };
  let settings: WorkflowSettings = { defaultProvider: options.agent, stageProviders: {} };
  const deps: WorkflowDeps = {
    agents,
    chat: new SqliteChatStore(db),
    workspace: new GitWorkspace({ check: async () => undefined }),
    projectDir: () => project,
    // O dataset fornece os insumos de referência no lugar das versões aprovadas pelo usuário.
    approved: async () => true,
    skills: new SkillFiles(join(options.root, 'src', 'main', 'modules', 'workflow', 'skills')),
    prefs: {
      get: () => settings,
      set: (next) => (settings = next),
      // Rodar o eval é aceitar mandar a transcrição do dataset ao provedor.
      consents: () => ({ claude: accepted, codex: accepted, opencode: accepted }),
      acceptConsent: () => undefined,
    },
    queue: { enqueue: (runId) => (queue.push(runId), runId), cancel: async () => undefined },
    redaction: new SqliteRedactionStore(db, async () => options.hiddenNames ?? null),
    // O palpite privado não faz parte do que o eval mede.
    hunches: { enabled: () => false, store: new SqliteHunchStore(db), readDecisions: () => [] },
    redactedCopy: new GitRedactedCopy(`${project}-ocultos`),
    // Nenhum caso do eval tem repositório ligado.
    code: {
      links: { get: () => null, set: () => undefined },
      source: new GitCodeSource(),
      workspace: new TempCodeWorkspace(`${project}-codigo`),
      approvals: { get: async () => null, approve: async () => undefined },
      chooseFolder: async () => null,
      privateDirs: () => [],
    },
    checks: { afterRun: (stage, dir, skill, changed) => refreshStage(artifacts, stage, dir, skill, changed) },
    emit: () => undefined,
    clock: { now: () => new Date().toISOString() },
  };
  return { deps, pending: queue };
}

/**
 * Manda o pedido da etapa e roda a fila até esvaziar, com a volta de revisão. Execução com erro lança.
 * Devolve quantas execuções foram: acima de uma, o app devolveu algo para o agente corrigir ou revisar.
 */
export async function runStage({ deps, pending }: ReturnType<typeof workflowDeps>, options: StageOptions, stage: AnyEvalStage, text = REQUESTS[stage], skill = SKILLS[stage]): Promise<number> {
  let count = 0;
  sendMessage(deps, { projectId: PROJECT_ID, stage, text, provider: options.agent, skill, model: options.model });
  for (let runId = pending.shift(); runId; runId = pending.shift()) {
    await runAgent(deps, runId, { checkpoint: null, save: () => undefined, signal: options.signal });
    const run = deps.chat.getRun(runId);
    if (options.signal.aborted) throw new Error('Interrompido.');
    count++;
    if (run?.state !== 'pronto') throw new Error(`${stage} (${run?.skill ?? skill}): ${run?.error ?? 'execução incompleta'}`);
  }
  return count;
}
