import { CONSENT_VERSION, PROVIDERS, type ProviderStatus } from '../../../../shared/contracts';
import { LOGIN_COMMANDS } from '../domain/providers';
import type { LoginCheck, WorkflowDeps } from '../ports';

/** Cada provedor: instalado, logado, em qual modo e se o aviso de dados já foi aceito. */
export async function listProviders(deps: WorkflowDeps): Promise<ProviderStatus[]> {
  const consents = deps.prefs.consents();
  return Promise.all(
    PROVIDERS.map(async (info) => {
      const check = await deps.agents[info.id].checkLogin().catch(
        (error: unknown): LoginCheck => ({
          installed: false,
          loggedIn: false,
          mode: null,
          detail: error instanceof Error ? error.message : String(error),
        }),
      );
      const consent = consents[info.id];
      return {
        id: info.id,
        label: info.label,
        ...check,
        commands: LOGIN_COMMANDS[info.id],
        consentAcceptedAt: consent?.version === CONSENT_VERSION ? consent.acceptedAt : null,
      };
    }),
  );
}
