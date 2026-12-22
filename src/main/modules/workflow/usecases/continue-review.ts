import { checkFixRequest, fixLoop, fixRequest, nextReviewStep, nextSkillRequest, REVIEW_LOOPS, reviewRequest } from '../domain/review-loop';
import type { RunRecord } from '../domain/run';
import type { StageCheckResult, WorkflowDeps } from '../ports';

/**
 * Depois de uma execução que terminou bem, põe na fila a próxima da volta de revisão (revisor,
 * correção ou a skill seguinte da etapa), na mesma sessão. Fora da volta, só mostra o que a checagem automática achou.
 */
export function continueReview(deps: WorkflowDeps, run: RunRecord, checks: StageCheckResult, artifactChanged: boolean): void {
  const fix = fixLoop(run.stage, run.skill);
  if (fix && artifactChanged && checks.problems.length) {
    // A primeira execução do autor é a do pedido; as outras são correções.
    const round = runsSinceRequest(deps, run, fix.author);
    if (round <= fix.rounds) {
      const count = checks.problems.length;
      return enqueue(deps, run, {
        skill: fix.author,
        request: checkFixRequest(checks.problems),
        text: `A checagem automática achou ${count} ${count === 1 ? 'erro' : 'erros'}. Correção automática, volta ${round} de ${fix.rounds}.`,
      });
    }
  }
  if (fix && artifactChanged && checks.next) {
    const { skill, problems } = checks.next;
    return enqueue(deps, run, { skill, request: nextSkillRequest(run.skill, problems), text: `Em seguida, a skill ${skill} continua a etapa.` });
  }
  const loop = REVIEW_LOOPS[run.stage];
  const step = loop
    ? nextReviewStep(loop, run.skill, {
        artifactChanged,
        findings: checks.reviewFindings === null ? null : checks.reviewFindings + checks.problems.length,
        reviews: runsSinceRequest(deps, run, loop.reviewer),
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
  enqueue(deps, run, next);
}

/** Cria e põe na fila a próxima execução, na mesma sessão, com o aviso no chat. */
function enqueue(deps: WorkflowDeps, run: RunRecord, next: { skill: string; request: string; text: string }): void {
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

/** Quantas execuções da skill houve desde a última mensagem da pessoa nesta etapa. */
function runsSinceRequest(deps: WorkflowDeps, run: RunRecord, skill: string): number {
  const messages = deps.chat.messages(run.projectId, run.stage);
  const lastAsk = messages.map((m) => m.role).lastIndexOf('voce');
  const runs = new Set(messages.slice(lastAsk + 1).flatMap((m) => (m.runId ? [m.runId] : [])));
  runs.add(run.id);
  return [...runs].filter((id) => deps.chat.getRun(id)?.skill === skill).length;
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
