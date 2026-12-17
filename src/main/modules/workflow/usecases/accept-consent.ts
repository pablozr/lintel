import { CONSENT_VERSION, type ProviderId } from '../../../../shared/contracts';
import type { WorkflowDeps } from '../ports';

/** Grava o aceite do aviso de dados com a data e a versão do texto (ADR-0017). */
export function acceptConsent(deps: WorkflowDeps, provider: ProviderId): void {
  deps.prefs.acceptConsent(provider, { acceptedAt: deps.clock.now(), version: CONSENT_VERSION });
}
