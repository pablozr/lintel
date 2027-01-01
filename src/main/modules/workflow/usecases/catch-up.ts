import { CONSENT_VERSION, type CatchUp, type CatchUpInput } from '../../../../shared/contracts';
import { CATCH_UP_INSTRUCTIONS, catchUpPrompt, readCatchUp, spokenLines } from '../domain/catch-up';
import { Redactor, REDACTION_NOTE } from '../domain/redaction';
import { ConsentRequired } from '../domain/run';
import type { WorkflowDeps } from '../ports';
import { askText } from './ask-text';

/** Passou disto, a pessoa já perdeu mais do que queria recuperar. A meta é 60 s. */
export const CATCH_UP_LIMIT_MS = 120_000;

/**
 * Resume as falas ao vivo até agora (ADR-0053). É uma pergunta de texto, fora da fila e da conversa:
 * nem as falas, nem o resumo, nem os marcadores da ocultação são gravados.
 */
export async function catchUp(
  deps: Pick<WorkflowDeps, 'agents' | 'prefs' | 'redaction' | 'code'>,
  input: CatchUpInput,
  cancelled: AbortSignal,
  limitMs = CATCH_UP_LIMIT_MS,
): Promise<CatchUp> {
  const { provider, projectId, model, effort } = input;
  if (deps.prefs.consents()[provider]?.version !== CONSENT_VERSION)
    throw new ConsentRequired('Aceite o aviso de dados deste provedor antes de usá-lo.');
  const lines = spokenLines(input.lines);
  if (!lines.length) throw new Error('Ainda não há o que resumir.');

  const names = await deps.redaction.names(projectId);
  const redactor = names && new Redactor(names, deps.redaction.entries(projectId));
  const sent = redactor ? lines.map((line) => ({ ...line, text: redactor.mask(line.text) })) : lines;
  const instructions = redactor ? `${CATCH_UP_INSTRUCTIONS}\n\n${REDACTION_NOTE}` : CATCH_UP_INSTRUCTIONS;
  const prompt = catchUpPrompt(sent, input.since);

  const signal = AbortSignal.any([cancelled, AbortSignal.timeout(limitMs)]);
  const answer = await askText(deps, provider, 'o-que-perdi', { instructions, prompt, model, effort, signal }).catch((error: unknown) => {
    if (cancelled.aborted) throw new Error('O resumo foi cancelado.');
    if (signal.aborted) throw new Error(`A resposta não chegou em ${Math.round(limitMs / 1000)} s.`);
    throw error;
  });
  const result = readCatchUp(redactor ? redactor.unmask(answer) : answer, lines);
  if (!result) throw new Error('A resposta veio vazia.');
  return { ...result, until: input.lines.reduce((last, line) => Math.max(last, Math.floor(line.at)), 0) };
}
