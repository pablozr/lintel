import type { ModelCatalog, ProviderId } from '../../../../shared/contracts';
import { CLI_DEFAULT_MODEL } from '../domain/providers';
import type { WorkflowDeps } from '../ports';

/** Os modelos do provedor. Se o CLI não responder, a tela ainda pode mandar com o padrão dele. */
export async function listModels(deps: WorkflowDeps, provider: ProviderId): Promise<ModelCatalog> {
  try {
    return { provider, models: await deps.agents[provider].listModels(), error: null };
  } catch (error) {
    return { provider, models: [CLI_DEFAULT_MODEL], error: error instanceof Error ? error.message : String(error) };
  }
}
