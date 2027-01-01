import { randomUUID } from 'node:crypto';
import { CONSENT_VERSION, type CatchUp, type CatchUpInput } from '../../../../shared/contracts';
import { CATCH_UP_INSTRUCTIONS, catchUpPrompt, readCatchUp, spokenLines } from '../domain/catch-up';
import { Redactor, REDACTION_NOTE } from '../domain/redaction';
import { ConsentRequired } from '../domain/run';
import type { AgentEvent, WorkflowDeps } from '../ports';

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
  const id = `o-que-perdi-${randomUUID()}`;
  const asking = (async () => {
    try {
      const cwd = await deps.code.workspace.create(id, []);
      signal.throwIfAborted();
      return await textOf(deps.agents[provider].ask({ cwd, instructions, prompt, model, effort, signal }));
    } finally {
      // Sem esperar: o CLI pode segurar a pasta por um instante, e a resposta já está pronta.
      void deps.code.workspace.remove(id).catch((error: unknown) => console.error('A pasta do resumo não saiu:', error));
    }
  })();

  // O provedor que não obedece ao cancelamento não prende a tela.
  const answer = await Promise.race([asking, whenAborted(signal)]).catch((error: unknown) => {
    if (cancelled.aborted) throw new Error('O resumo foi cancelado.');
    if (signal.aborted) throw new Error(`A resposta não chegou em ${Math.round(limitMs / 1000)} s.`);
    throw error;
  });
  const result = readCatchUp(redactor ? redactor.unmask(answer) : answer, lines);
  if (!result) throw new Error('A resposta veio vazia.');
  return { ...result, until: input.lines.reduce((last, line) => Math.max(last, Math.floor(line.at)), 0) };
}

async function textOf(events: AsyncIterable<AgentEvent>): Promise<string> {
  let text = '';
  for await (const event of events) {
    if (event.type === 'texto') text += event.text;
    else if (event.type === 'erro') throw new Error(event.message);
    else if (event.type === 'fim') return text;
  }
  throw new Error('A resposta parou no meio.');
}

function whenAborted(signal: AbortSignal): Promise<never> {
  return new Promise((_resolve, reject) => {
    const stop = () => reject(new Error('Cancelado.'));
    if (signal.aborted) stop();
    else signal.addEventListener('abort', stop, { once: true });
  });
}
