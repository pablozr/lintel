import { computed, inject, Injectable, signal } from '@angular/core';
import { EXAMPLE_PROJECT, type LoginCommand, type ProviderId, type ProviderStatus, type VoiceModels } from '../../../shared/contracts';
import { LINTEL_API } from './api';
import { errorMessage } from './format';
import { Workspace } from './workspace';

const DONE_KEY = 'lintel.primeiros-passos';
/** Com que folga a tela pergunta pelo download. */
const POLL_MS = 500;

const ready = (p: ProviderStatus) => p.installed && p.loggedIn;

/**
 * Os três passos até a primeira ata: conectar uma IA, baixar os modelos de voz e ter um projeto.
 * Prontos ou dispensados uma vez, não voltam: a escolha fica no localStorage, porque é da máquina.
 */
@Injectable({ providedIn: 'root' })
export class FirstSteps {
  private readonly api = inject(LINTEL_API);
  private readonly ws = inject(Workspace);
  private polling = false;

  readonly closed = signal(localStorage.getItem(DONE_KEY) !== null);
  /** Só depois da lista de projetos: sem ela, quem já tem projeto veria os passos piscarem. */
  private readonly loaded = signal(false);
  readonly providers = signal<ProviderStatus[] | null>(null);
  readonly models = signal<VoiceModels | null>(null);
  readonly checking = signal(false);
  readonly opening = signal(false);

  /** A IA que já dá para usar. */
  readonly connected = computed(() => this.providers()?.find(ready) ?? null);
  readonly hasProject = computed(() => this.ws.active().length > 0);
  readonly complete = computed(() => !!this.connected() && this.models()?.state === 'prontos' && this.hasProject());
  /** Quem já tem projeto só vê os passos se faltar algum: nada pisca na tela enquanto confere. */
  readonly visible = computed(
    () => this.loaded() && !this.closed() && !this.complete() && (!this.hasProject() || (this.providers() !== null && this.models() !== null)),
  );

  /** Chame depois de carregar os projetos. */
  async load(): Promise<void> {
    this.loaded.set(true);
    if (this.closed()) return;
    await Promise.all([this.readProviders(), this.readModels()]);
    this.finish();
  }

  /** Confere os logins de novo: a pessoa instala e entra pelo terminal, fora do app. */
  async check(): Promise<void> {
    if (this.checking()) return;
    this.ws.error.set(null);
    await this.readProviders();
  }

  private async readProviders(): Promise<void> {
    this.checking.set(true);
    await this.quietly(async () => {
      const providers = await this.api.workflow.providers();
      await this.useConnected(providers);
      this.providers.set(providers);
    });
    this.checking.set(false);
    this.finish();
  }

  async download(): Promise<void> {
    await this.ws.run(async () => this.models.set(await this.api.meetings.downloadModels()));
    void this.poll();
  }

  /** Abre o projeto de exemplo na ata, criando-o na primeira vez. */
  async openExample(): Promise<void> {
    if (this.opening()) return;
    this.opening.set(true);
    await this.ws.run(async () => {
      const project =
        this.ws.active().find((p) => p.name === EXAMPLE_PROJECT) ?? (await this.api.projects.create({ name: EXAMPLE_PROJECT }));
      await this.api.meetings.addExample(project.id);
      await this.ws.load();
      await this.ws.open(project.id, 'ata');
    });
    this.opening.set(false);
    this.finish();
  }

  dismiss(): void {
    localStorage.setItem(DONE_KEY, 'sim');
    this.closed.set(true);
  }

  /** Fora do `ws.run`: a conferência ao abrir apagaria o erro de quem carregou os projetos. */
  private async quietly(action: () => Promise<void>): Promise<void> {
    try {
      await action();
    } catch (error) {
      this.ws.error.update((shown) => shown ?? errorMessage(error));
    }
  }

  private async readModels(): Promise<void> {
    await this.quietly(async () => this.models.set(await this.api.meetings.models()));
    if (this.models()?.state === 'baixando') void this.poll();
  }

  private async poll(): Promise<void> {
    if (this.polling) return;
    this.polling = true;
    while (this.models()?.state === 'baixando') {
      await new Promise((resolve) => setTimeout(resolve, POLL_MS));
      // Fora do `ws.run`, que apagaria a cada volta o erro de outra tela.
      try {
        this.models.set(await this.api.meetings.models());
      } catch (error) {
        this.models.update((m) => m && { ...m, state: 'falhou', error: errorMessage(error) });
      }
    }
    this.polling = false;
    this.finish();
  }

  /** Quem conectou só o ChatGPT não pode cair no Claude na primeira ata: o padrão passa a ser o que funciona. */
  private async useConnected(providers: readonly ProviderStatus[]): Promise<void> {
    const usable = providers.find(ready);
    const settings = await this.api.workflow.getSettings();
    const current = providers.find((p) => p.id === settings.defaultProvider);
    if (usable && !(current && ready(current))) await this.api.workflow.setSettings({ ...settings, defaultProvider: usable.id });
  }

  private finish(): void {
    if (this.complete()) this.dismiss();
  }
}

/** O que falta rodar no terminal: instalar, se preciso, e entrar com a assinatura. A chave de API fica nas configurações. */
export function terminalSteps(provider: ProviderStatus): LoginCommand[] {
  return provider.commands.slice(provider.installed ? 1 : 0, 2);
}

/** Sem escolha, a primeira opção é a que já está instalada; senão, a primeira da lista. */
export function suggestedProvider(providers: readonly ProviderStatus[], chosen: ProviderId | null): ProviderStatus | undefined {
  return providers.find((p) => p.id === chosen) ?? providers.find((p) => p.installed) ?? providers[0];
}

/** `0,9 GB` ou `45 MB`, como o Windows e as lojas mostram o tamanho de um download. */
export function downloadSize(bytes: number): string {
  const gb = bytes / 1e9;
  if (gb >= 0.1) return `${gb.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} GB`;
  return `${Math.max(1, Math.round(bytes / 1e6))} MB`;
}
