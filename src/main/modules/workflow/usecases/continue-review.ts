import { fixRequest, nextReviewStep, REVIEW_LOOPS, reviewRequest } from '../domain/review-loop';
import type { RunRecord } from '../domain/run';
import type { StageCheckResult, WorkflowDeps } from '../ports';

/**
 * Depois de uma execução que terminou bem, põe na fila a próxima da volta de revisão (revisor ou
 * correção), na mesma sessão. Fora da volta, só mostra o que a checagem automática achou.
 */
export function continueReview(deps: WorkflowDeps, run: RunRecord, checks: StageCheckResult, artifactChanged: boolean): void {
  const loop = REVIEW_LOOPS[run.stage];
  const step = loop
    ? nextReviewStep(loop, run.skill, {
        artifactChanged,
        findings: checks.reviewFindings === null ? null : checks.reviewFindings + checks.problems.length,
        reviews: reviewsSinceRequest(deps, run, loop.reviewer),
      })
    : null;

  if (!loop || !step || step.kind === 'fim') {
    if (step?.kind === 'fim') notice(deps, run, step.message);
    if (checks.problems.length)
      notice(deps, run, `A checagem automática achou ${checks.problems.length} ${checks.problems.length === 1 ? 'problema' : 'problemas'}:\n${checks.problems.map((p) => `- ${p}`).join('\n')}`);
    return;
  }

  const next =
    step.kind === 'revisar'
      ? { skill: loop.reviewer, request: reviewRequest(loop, step.round), text: `Revisão automática, volta ${step.round} de ${loop.rounds}.` }
      : {
          skill: loop.author,
          request: fixRequest(loop, checks.problems),
          text: `A revisão achou ${step.findings} ${step.findings === 1 ? 'ponto' : 'pontos'}. Correção automática, volta ${step.round} de ${loop.rounds}.`,
        };
  const queued = deps.chat.createRun({
    projectId: run.projectId,
    stage: run.stage,
    sessionId: run.sessionId,
    provider: run.provider,
    skill: next.skill,
    request: next.request,
    model: run.model,
    effort: run.effort,
  });
  notice(deps, run, next.text, queued.id);
  deps.chat.updateRun(queued.id, { jobId: deps.queue.enqueue(queued.id) });
}

/** Quantas execuções do revisor houve desde a última mensagem da pessoa nesta etapa. */
function reviewsSinceRequest(deps: WorkflowDeps, run: RunRecord, reviewer: string): number {
  const messages = deps.chat.messages(run.projectId, run.stage);
  const lastAsk = messages.map((m) => m.role).lastIndexOf('voce');
  const runs = new Set(messages.slice(lastAsk + 1).flatMap((m) => (m.runId ? [m.runId] : [])));
  runs.add(run.id);
  return [...runs].filter((id) => deps.chat.getRun(id)?.skill === reviewer).length;
}

function notice(deps: WorkflowDeps, run: RunRecord, text: string, runId = run.id): void {
  deps.chat.addMessage(run.projectId, run.stage, {
    role: 'sistema',
    provider: run.provider,
    model: null,
    text,
    runId,
    tools: [],
    files: [],
    diff: null,
    commit: null,
    thinking: null,
  });
}
