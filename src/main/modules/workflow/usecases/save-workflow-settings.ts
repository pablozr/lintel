import { PROVIDERS, STAGES, type ProviderId, type WorkflowSettings } from '../../../../shared/contracts';
import type { WorkflowDeps } from '../ports';

/** Provedor padrão e por etapa. Valores desconhecidos são recusados. */
export function saveWorkflowSettings(deps: WorkflowDeps, settings: WorkflowSettings): WorkflowSettings {
  if (!isProvider(settings.defaultProvider)) throw new TypeError('Provedor padrão desconhecido.');
  const stageProviders: WorkflowSettings['stageProviders'] = {};
  for (const stage of STAGES) {
    const provider = settings.stageProviders[stage.id];
    if (provider === undefined) continue;
    if (!isProvider(provider)) throw new TypeError(`Provedor desconhecido na etapa ${stage.label}.`);
    stageProviders[stage.id] = provider;
  }
  const next = { defaultProvider: settings.defaultProvider, stageProviders };
  deps.prefs.set(next);
  return next;
}

export function isProvider(value: unknown): value is ProviderId {
  return PROVIDERS.some((p) => p.id === value);
}
