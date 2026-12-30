import { CURRENT_STATE_SKILL } from '../../../../shared/current-state';
import { CONSENT_VERSION, PROVIDERS, type SendMessageInput, type ThreadView } from '../../../../shared/contracts';
import { ConsentRequired, message, RunInProgress, UnknownSkill } from '../domain/run';
import type { WorkflowDeps } from '../ports';
import { codeRefusal } from './code-run';
import { getThread } from './get-thread';

/**
 * Grava a mensagem e põe a execução na fila (ADR-0021).
 * Mesmo provedor da sessão atual: a execução retoma a sessão. Outro: começa uma com repasse.
 */
export function sendMessage(deps: WorkflowDeps, input: SendMessageInput): ThreadView {
  const { projectId, stage, provider } = input;
  const text = input.text.trim();
  if (!text) throw new TypeError('Escreva uma mensagem.');
  if (!deps.skills.get(input.skill)) throw new UnknownSkill(`Skill desconhecida: ${input.skill}`);
  if (deps.prefs.consents()[provider]?.version !== CONSENT_VERSION)
    throw new ConsentRequired('Aceite o aviso de dados deste provedor antes de usá-lo.');
  if (deps.chat.activeRun(projectId, stage)) throw new RunInProgress('Espere a execução terminar ou cancele.');
  deps.projectDir(projectId);
  const refusal = input.skill === CURRENT_STATE_SKILL ? codeRefusal(deps, projectId, provider) : null;
  if (refusal) throw new Error(refusal);

  const latest = deps.chat.latestSession(projectId, stage);
  const session = latest?.provider === provider ? latest : deps.chat.createSession(projectId, stage, provider);
  const run = deps.chat.createRun({
    projectId,
    stage,
    sessionId: session.id,
    provider,
    skill: input.skill,
    request: text,
    model: input.model ?? null,
    effort: input.effort ?? null,
  });
  deps.chat.addMessage(projectId, stage, message('voce', provider, text, run.id));
  if (latest && latest.provider !== provider) {
    const label = (id: string) => PROVIDERS.find((p) => p.id === id)?.label ?? id;
    deps.chat.addMessage(
      projectId,
      stage,
      message('sistema', provider, `Thread passada de ${label(latest.provider)} para ${label(provider)}, com um resumo da conversa.`, run.id),
    );
  }
  deps.chat.updateRun(run.id, { jobId: deps.queue.enqueue(run.id) });
  return getThread(deps, projectId, stage);
}
