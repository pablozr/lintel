import { CONSENT_VERSION, type HunchRound } from '../../../../shared/contracts';
import { HUNCH_INSTRUCTIONS, hunchPrompt, MAX_REQUIREMENTS, readHunches } from '../domain/hunch';
import { Redactor, REDACTION_NOTE } from '../domain/redaction';
import type { RunRecord } from '../domain/run';
import type { WorkflowDeps } from '../ports';
import { askText } from './ask-text';

type Deps = Pick<WorkflowDeps, 'agents' | 'approved' | 'chat' | 'code' | 'hunches' | 'prefs' | 'projectDir' | 'redaction' | 'workspace'>;

/** Passou disto, a arquitetura já pode estar chegando. */
export const HUNCH_LIMIT_MS = 45_000;

/** Por execução: sair da etapa e voltar espera a mesma resposta, sem gastar outra chamada. */
const asking = new Map<string, Promise<HunchRound | null>>();

/**
 * As perguntas do palpite privado, na primeira geração da arquitetura (ADR-0054). É um extra da
 * espera: o que falhar aqui vira null, e a geração nem fica sabendo.
 */
export function askHunches(deps: Deps, projectId: string, limitMs = HUNCH_LIMIT_MS): Promise<HunchRound | null> {
  const run = generating(deps, projectId);
  if (!run) return Promise.resolve(null);
  const shared = asking.get(run.id);
  if (shared) return shared;
  // O erro do provedor pode trazer trecho dos requisitos: não vai para o log.
  const round = load(deps, run, limitMs)
    .catch(() => null)
    .finally(() => asking.delete(run.id));
  asking.set(run.id, round);
  return round;
}

/** A geração em que dá para perguntar agora, ou null. */
function generating({ chat, hunches }: Deps, projectId: string): RunRecord | null {
  const run = chat.activeRun(projectId, 'arquitetura');
  return run?.skill === 'arquiteto' && hunches.enabled() && !hunches.store.muted(projectId) ? run : null;
}

async function load(deps: Deps, run: RunRecord, limitMs: number): Promise<HunchRound | null> {
  const { projectId, provider, model } = run;
  const { store } = deps.hunches;
  const dir = deps.projectDir(projectId);
  // Com a arquitetura na pasta, a pessoa já pode tê-la visto: não é mais a opinião dela antes da IA.
  if ((await deps.workspace.readText(dir, 'arquitetura/decisoes.yaml')) !== null) return null;
  if (store.questions(run.id)) return openRound(deps, run.id);

  if (deps.prefs.consents()[provider]?.version !== CONSENT_VERSION || store.answered(projectId).length) return null;
  if (!(await deps.approved(dir, 'requisitos'))) return null;
  const requirements = await deps.workspace.readText(dir, 'requisitos/requisitos.yaml');
  if (!requirements?.trim() || requirements.length > MAX_REQUIREMENTS) return null;
  const names = await deps.redaction.names(projectId);
  const redactor = names && new Redactor(names, deps.redaction.entries(projectId));

  // As esperas acima deixam passar uma execução cancelada ou a opção desligada.
  if (generating(deps, projectId)?.id !== run.id || !store.claim(run.id, projectId)) return null;
  const answer = await askText(deps, provider, 'palpite', {
    instructions: redactor ? `${HUNCH_INSTRUCTIONS}\n\n${REDACTION_NOTE}` : HUNCH_INSTRUCTIONS,
    prompt: hunchPrompt(redactor ? redactor.mask(requirements) : requirements),
    model,
    effort: null,
    signal: AbortSignal.timeout(limitMs),
  });
  if (generating(deps, projectId)?.id !== run.id) return null;
  store.save(run.id, readHunches(redactor ? redactor.unmask(answer) : answer));
  return openRound(deps, run.id);
}

/** O que falta responder numa geração, ou null se não falta nada. */
export function openRound({ hunches }: Pick<WorkflowDeps, 'hunches'>, runId: string): HunchRound | null {
  const open = (hunches.store.questions(runId) ?? []).filter((hunch) => hunch.answer === undefined);
  return open.length ? { runId, open: open.map(({ question, options }) => ({ question, options })) } : null;
}
