import { inject, Injectable, signal } from '@angular/core';
import type { ModelCatalog, ModelOption, ProviderId } from '../../../shared/contracts';
import { LINTEL_API } from './api';

/** A escolha de modelo e raciocínio de um provedor. Null é o padrão do CLI. */
export interface ModelChoice {
  model: string | null;
  effort: string | null;
}

const STORAGE_KEY = 'lintel.modelos';
const DEFAULT_CHOICE: ModelChoice = { model: null, effort: null };

/** Rótulos dos níveis que os CLIs usam hoje. Nível novo aparece com o nome que o CLI deu. */
const EFFORT_LABELS: Record<string, string> = {
  minimal: 'Mínimo',
  low: 'Baixo',
  medium: 'Médio',
  high: 'Alto',
  xhigh: 'Muito alto',
  max: 'Máximo',
  ultra: 'Ultra',
  persistent: 'Persistente',
};

export const effortLabel = (effort: string) => EFFORT_LABELS[effort] ?? effort;

/**
 * Os modelos de cada provedor, lidos do CLI pelo main, e a última escolha da pessoa em cada um.
 * A escolha fica no localStorage: é preferência da máquina, não do projeto.
 */
@Injectable({ providedIn: 'root' })
export class Models {
  private readonly api = inject(LINTEL_API);
  private readonly loads = new Map<ProviderId, Promise<void>>();
  readonly catalogs = signal<Partial<Record<ProviderId, ModelCatalog>>>({});
  readonly choices = signal<Partial<Record<ProviderId, ModelChoice>>>(readChoices());

  /** Pede a lista uma vez por provedor; uma falha volta como `error` no catálogo, e tenta de novo depois. */
  load(provider: ProviderId): Promise<void> {
    const pending = this.loads.get(provider);
    if (pending) return pending;
    const load = this.api.workflow
      .models(provider)
      .then((catalog) => {
        this.catalogs.update((all) => ({ ...all, [provider]: catalog }));
        if (catalog.error) this.loads.delete(provider);
      })
      .catch(() => void this.loads.delete(provider));
    this.loads.set(provider, load);
    return load;
  }

  choice(provider: ProviderId): ModelChoice {
    return this.choices()[provider] ?? DEFAULT_CHOICE;
  }

  /** O modelo escolhido, se a lista já chegou. */
  option(provider: ProviderId, model: string | null): ModelOption | undefined {
    return this.catalogs()[provider]?.models.find((m) => m.id === model);
  }

  choose(provider: ProviderId, choice: ModelChoice): void {
    this.choices.update((all) => ({ ...all, [provider]: choice }));
    localStorage.setItem(STORAGE_KEY, JSON.stringify(this.choices()));
  }
}

function readChoices(): Partial<Record<ProviderId, ModelChoice>> {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as unknown;
    return saved && typeof saved === 'object' ? (saved as Partial<Record<ProviderId, ModelChoice>>) : {};
  } catch {
    return {};
  }
}
