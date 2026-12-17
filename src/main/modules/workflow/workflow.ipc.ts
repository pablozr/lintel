import { STAGES, workflowChannels, type SendMessageInput, type StageId, type WorkflowSettings } from '../../../shared/contracts';
import { expectString, type IpcRegistry } from '../../platform/ipc';
import type { WorkflowDeps } from './ports';
import { acceptConsent } from './usecases/accept-consent';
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
  ipc.handle(workflowChannels.setSettings, (_e, settings) => saveWorkflowSettings(deps, toSettings(settings)));
}

function toStage(value: unknown): StageId {
  const stage = STAGES.find((s) => s.id === value);
  if (!stage) throw new TypeError(`Etapa desconhecida: ${String(value)}`);
  return stage.id;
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
