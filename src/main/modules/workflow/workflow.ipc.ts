import { workflowChannels, type CatchUpInput, type CatchUpLine, type SendMessageInput, type WorkflowSettings } from '../../../shared/contracts';
import { expectString, toStage, type IpcRegistry } from '../../platform/ipc';
import type { WorkflowDeps } from './ports';
import { acceptConsent } from './usecases/accept-consent';
import { catchUp } from './usecases/catch-up';
import { cancelRun } from './usecases/cancel-run';
import { getThread } from './usecases/get-thread';
import { listModels } from './usecases/list-models';
import { listProviders } from './usecases/list-providers';
import { isProvider, saveWorkflowSettings } from './usecases/save-workflow-settings';
import { sendMessage } from './usecases/send-message';

export function registerWorkflowIpc(ipc: IpcRegistry, deps: WorkflowDeps): void {
  ipc.handle(workflowChannels.thread, (_e, projectId, stage) =>
    getThread(deps, expectString(projectId, 'projeto'), toStage(stage)),
  );
  ipc.handle(workflowChannels.send, (_e, input) => sendMessage(deps, toSendInput(input)));
  ipc.handle(workflowChannels.cancel, (_e, runId) => cancelRun(deps, expectString(runId, 'execução')));
  ipc.handle(workflowChannels.providers, () => listProviders(deps));
  ipc.handle(workflowChannels.acceptConsent, (_e, provider) => {
    acceptConsent(deps, toProvider(provider));
    return listProviders(deps);
  });
  ipc.handle(workflowChannels.skills, () => deps.skills.list());
  ipc.handle(workflowChannels.getSettings, () => deps.prefs.get());
  ipc.handle(workflowChannels.models, (_e, provider) => listModels(deps, toProvider(provider)));
  // Há uma gravação por vez, e o resumo é dela: um pedido novo toma o lugar do anterior.
  let asking: AbortController | null = null;
  ipc.handle(workflowChannels.catchUp, (_e, input) => {
    const request = toCatchUpInput(input);
    asking?.abort();
    asking = new AbortController();
    return catchUp(deps, request, asking.signal);
  });
  ipc.handle(workflowChannels.cancelCatchUp, () => asking?.abort());
  ipc.handle(workflowChannels.setSettings, (_e, settings) => saveWorkflowSettings(deps, toSettings(settings)));
}

function toProvider(value: unknown) {
  if (!isProvider(value)) throw new TypeError(`Provedor desconhecido: ${String(value)}`);
  return value;
}

function toSendInput(value: unknown): SendMessageInput {
  const { projectId, stage, text, provider, skill, model, effort } = (value ?? {}) as Partial<Record<keyof SendMessageInput, unknown>>;
  return {
    projectId: expectString(projectId, 'projeto'),
    stage: toStage(stage),
    text: expectString(text, 'mensagem'),
    provider: toProvider(provider),
    skill: expectString(skill, 'skill'),
    model: toOptionalName(model, 'modelo'),
    effort: toOptionalName(effort, 'raciocínio'),
  };
}

/** Folga sobre uma reunião de um dia inteiro; acima disto o pedido não veio da tela. */
const MAX_LINES = 20_000;
const MAX_CHARS = 1_000_000;

function toCatchUpInput(value: unknown): CatchUpInput {
  const { projectId, provider, model, effort, lines, since } = (value ?? {}) as Partial<Record<keyof CatchUpInput, unknown>>;
  if (!Array.isArray(lines) || lines.length > MAX_LINES) throw new TypeError('falas inválidas');
  const clean = lines.map(toCatchUpLine);
  if (clean.reduce((sum, line) => sum + line.text.length, 0) > MAX_CHARS) throw new TypeError('falas inválidas');
  return {
    projectId: expectString(projectId, 'projeto'),
    provider: toProvider(provider),
    model: toOptionalName(model, 'modelo'),
    effort: toOptionalName(effort, 'raciocínio'),
    lines: clean,
    since: since === null || since === undefined ? null : toSeconds(since),
  };
}

function toCatchUpLine(value: unknown): CatchUpLine {
  const { at, track, text } = (value ?? {}) as Partial<Record<keyof CatchUpLine, unknown>>;
  return { at: toSeconds(at), track: track === 'mic' || track === 'sistema' ? track : null, text: expectString(text, 'fala') };
}

function toSeconds(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) throw new TypeError('tempo inválido');
  return value;
}

/** Nome de modelo ou nível vindo do composer: texto curto, sem espaço, ou null para o padrão. */
function toOptionalName(value: unknown, label: string): string | null {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string' || value.length > 200 || /\s/.test(value)) throw new TypeError(`${label} inválido`);
  return value;
}

function toSettings(value: unknown): WorkflowSettings {
  const { defaultProvider, stageProviders } = (value ?? {}) as Partial<Record<keyof WorkflowSettings, unknown>>;
  const stages = (stageProviders && typeof stageProviders === 'object' ? stageProviders : {}) as WorkflowSettings['stageProviders'];
  return { defaultProvider: defaultProvider as WorkflowSettings['defaultProvider'], stageProviders: stages };
}
