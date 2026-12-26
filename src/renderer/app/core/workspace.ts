import { computed, inject, Injectable, signal } from '@angular/core';
import type { ProjectSummary, StageId } from '../../../shared/contracts';
import { LINTEL_API } from './api';
import { currentStage, errorMessage } from './format';

export type View = { kind: 'inicio' } | { kind: 'configuracoes' } | { kind: 'projeto'; id: string; stage: StageId };
const SLOW_READ_MS = 15_000;

/** Estado da tela: a lista de projetos e o que está aberto. */
@Injectable({ providedIn: 'root' })
export class Workspace {
  private readonly api = inject(LINTEL_API);

  /** Sobe a cada pedido de troca de tela. */
  private navigation = 0;
  /** Uma atualização explícita ou aprovação pode ultrapassar a leitura da navegação. */
  private revision = 0;
  private readonly inFlight = new Set<{ started: number }>();
  private pending: { id: string; seq: number } | undefined;
  private timeout?: ReturnType<typeof setTimeout>;
  private readonly check = signal<'checking' | 'failed' | 'slow' | null>(null);
  readonly verification = this.check.asReadonly();

  private verify(state: 'checking' | 'failed' | null): void {
    clearTimeout(this.timeout);
    this.check.set(state);
    // IPC não oferece cancelamento. Libera a tentativa manual, sem disparar leituras em série.
    if (state === 'checking') this.timeout = setTimeout(() => this.check.set('slow'), SLOW_READ_MS);
  }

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
    this.error.set(null);
    if (stage && this.openProject()?.id === id) {
      this.view.set({ kind: 'projeto', id, stage });
      this.pending = { id, seq };
      void this.checkStages();
      return;
    }
    try {
      const project = await this.api.projects.open(id);
      if (seq !== this.navigation) return;
      this.replace(project);
      this.verify(null);
      this.view.set({ kind: 'projeto', id, stage: stage ?? currentStage(project.stages)?.id ?? 'reunioes' });
    } catch (error) {
      if (seq !== this.navigation) return;
      if (this.verification()) this.verify('failed');
      this.error.set(errorMessage(error));
    }
  }

  /** Agrupa cliques na última leitura pedida. Reserva uma segunda vaga se o IPC não responder. */
  private async checkStages(): Promise<void> {
    while (this.pending) {
      const { id, seq } = this.pending;
      if (seq !== this.navigation) {
        this.pending = undefined;
        return;
      }
      const started = Date.now();
      if (this.inFlight.size >= 2 || [...this.inFlight].some((read) => started - read.started < SLOW_READ_MS)) {
        this.verify('checking');
        return;
      }
      this.pending = undefined;
      const read = { started };
      this.inFlight.add(read);
      await this.refresh(id);
      this.inFlight.delete(read);
    }
  }

  /** Relê o projeto sem mudar a tela: o estado das etapas muda com as execuções e aprovações. */
  async refresh(id: string): Promise<void> {
    const seq = this.navigation;
    const visible = this.openProject()?.id === id;
    const revision = visible ? ++this.revision : this.revision;
    const current = () => seq === this.navigation && revision === this.revision;
    if (visible) {
      this.pending = undefined;
      this.verify('checking');
      this.error.set(null);
    }
    try {
      const project = await this.api.projects.open(id);
      if (!current()) return;
      this.replace(project);
      if (visible) this.verify(null);
    } catch (error) {
      if (!current()) return;
      if (visible) this.verify('failed');
      this.error.set(errorMessage(error));
    }
  }

  async approve(id: string, stage: StageId, by: string): Promise<boolean> {
    if (this.openProject()?.id === id && this.verification()) return false;
    return this.run(async () => {
      this.replace(await this.api.projects.approve(id, stage, by));
      if (this.openProject()?.id === id) {
        this.revision++;
        this.pending = undefined;
        this.verify(null);
      }
    });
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
    return this.run(async () => {
      this.replace(await this.api.projects.rename(id, name));
      if (this.openProject()?.id === id && this.verification()) await this.refresh(id);
    });
  }

  async archive(id: string): Promise<boolean> {
    return this.run(async () => {
      this.replace(await this.api.projects.archive(id));
      this.show({ kind: 'inicio' });
    });
  }

  show(view: View): void {
    this.navigation++;
    this.verify(null);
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
