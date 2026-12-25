import { computed, inject, Injectable, signal } from '@angular/core';
import type { ProjectSummary, StageId } from '../../../shared/contracts';
import { LINTEL_API } from './api';
import { currentStage, errorMessage } from './format';

export type View = { kind: 'inicio' } | { kind: 'configuracoes' } | { kind: 'projeto'; id: string; stage: StageId };

/** Estado da tela: a lista de projetos e o que está aberto. */
@Injectable({ providedIn: 'root' })
export class Workspace {
  private readonly api = inject(LINTEL_API);

  /** Sobe a cada pedido de troca de tela. */
  private navigation = 0;

  readonly projects = signal<ProjectSummary[]>([]);
  readonly view = signal<View>({ kind: 'inicio' });
  readonly error = signal<string | null>(null);
  /** Paleta Ctrl+K aberta. */
  readonly paletteOpen = signal(false);

  readonly active = computed(() => this.projects().filter((p) => !p.archived));
  readonly archived = computed(() => this.projects().filter((p) => p.archived));
  readonly openProject = computed(() => {
    const view = this.view();
    return view.kind === 'projeto' ? this.projects().find((p) => p.id === view.id) : undefined;
  });

  async load(): Promise<void> {
    await this.run(async () => this.projects.set(await this.api.projects.list()));
  }

  /** Vale o último clique: uma resposta que chega atrasada não tira a pessoa de onde ela já foi. */
  async open(id: string, stage?: StageId): Promise<void> {
    const seq = ++this.navigation;
    await this.run(async () => {
      const project = await this.api.projects.open(id);
      this.replace(project);
      if (seq === this.navigation) this.view.set({ kind: 'projeto', id, stage: stage ?? currentStage(project.stages)?.id ?? 'reunioes' });
    });
  }

  /** Relê o projeto sem mudar a tela: o estado das etapas muda com as execuções e aprovações. */
  async refresh(id: string): Promise<void> {
    await this.run(async () => this.replace(await this.api.projects.open(id)));
  }

  async approve(id: string, stage: StageId, by: string): Promise<boolean> {
    return this.run(async () => this.replace(await this.api.projects.approve(id, stage, by)));
  }

  /**
   * Novo projeto como no T3 Code: o seletor do Windows escolhe (ou cria) a pasta, e ela vira o
   * projeto com o nome dela. Uma pasta que já é projeto do Lintel só volta para a lista.
   */
  async createFromFolder(): Promise<boolean> {
    const dir = await this.api.settings.chooseFolder();
    if (!dir) return false;
    return this.run(async () => {
      const project = await this.api.projects.create({ dir });
      this.projects.update((list) => [...list.filter((p) => p.id !== project.id), project]);
      await this.open(project.id);
    });
  }

  /** Traz de volta uma cópia feita pelo app e abre o projeto. */
  async restoreBackup(dir: string): Promise<boolean> {
    return this.run(async () => {
      const project = await this.api.projects.restoreBackup(dir);
      this.projects.update((list) => [...list.filter((p) => p.id !== project.id), project]);
      await this.open(project.id);
    });
  }

  async rename(id: string, name: string): Promise<boolean> {
    return this.run(async () => this.replace(await this.api.projects.rename(id, name)));
  }

  async archive(id: string): Promise<boolean> {
    return this.run(async () => {
      this.replace(await this.api.projects.archive(id));
      this.view.set({ kind: 'inicio' });
    });
  }

  show(view: View): void {
    this.navigation++;
    this.error.set(null);
    this.view.set(view);
  }

  /** Roda a ação e mostra o erro na tela em vez de deixar a promessa rejeitar. */
  async run(action: () => Promise<unknown>): Promise<boolean> {
    this.error.set(null);
    try {
      await action();
      return true;
    } catch (error) {
      this.error.set(errorMessage(error));
      return false;
    }
  }

  private replace(project: ProjectSummary): void {
    this.projects.update((list) => list.map((p) => (p.id === project.id ? project : p)));
  }
}
