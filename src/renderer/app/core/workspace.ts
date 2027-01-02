import { computed, inject, Injectable, signal } from '@angular/core';
import type { ProjectSummary, StageId } from '../../../shared/contracts';
import { LINTEL_API } from './api';
import { errorMessage, landingStage } from './format';
import { click, stillLast } from './last-click';

export type View = { kind: 'inicio' } | { kind: 'configuracoes' } | { kind: 'projeto'; id: string; stage: StageId };
const SLOW_READ_MS = 15_000;

/** Estado da tela: a lista de projetos e o que está aberto. */
@Injectable({ providedIn: 'root' })
export class Workspace {
  private readonly api = inject(LINTEL_API);

  /** Sobe a cada troca de tela. */
  private navigation = 0;
  /** Uma atualização explícita ou aprovação pode ultrapassar a leitura da navegação. */
  private revision = 0;
  /** Cada leitura leva um número; a que começou antes da última aplicada no projeto traz dados velhos. */
  private reading = 0;
  private readonly applied = new Map<string, number>();
  /** O número da última lista inteira aplicada. */
  private listed = 0;
  private readonly inFlight = new Set<{ started: number }>();
  private pending: { id: string; seq: number } | undefined;
  private timeout?: ReturnType<typeof setTimeout>;
  private readonly check = signal<'checking' | 'failed' | 'slow' | null>(null);
  readonly verification = this.check.asReadonly();

  private setVerification(state: 'checking' | 'failed' | null): void {
    clearTimeout(this.timeout);
    this.check.set(state);
    // IPC não oferece cancelamento. Libera a tentativa manual, sem disparar leituras em série.
    if (state === 'checking') this.timeout = setTimeout(() => this.check.set('slow'), SLOW_READ_MS);
  }

  readonly projects = signal<ProjectSummary[]>([]);
  readonly view = signal<View>({ kind: 'inicio' });
  readonly error = signal<string | null>(null);
  /** Quem está escrevendo na conversa aberta, e em que etapa; o chat publica. */
  readonly writing = signal<{ projectId: string; stage: StageId; name: string } | null>(null);
  /** Paleta Ctrl+K aberta. */
  readonly paletteOpen = signal(false);
  /** Pergunta antes de a tela trocar e levar junto o que está por salvar; registrada pela transcrição. */
  guard: ((wanted: () => boolean) => true | Promise<boolean>) | null = null;

  readonly active = computed(() => this.projects().filter((p) => !p.archived));
  readonly archived = computed(() => this.projects().filter((p) => p.archived));
  readonly openProject = computed(() => {
    const view = this.view();
    return view.kind === 'projeto' ? this.projects().find((p) => p.id === view.id) : undefined;
  });

  async load(): Promise<void> {
    const read = ++this.reading;
    await this.run(async () => {
      const list = await this.api.projects.list();
      if (read < this.listed) return;
      this.listed = read;
      // O que mudou, ou foi criado, depois do pedido da lista vale mais do que ela.
      const newer = new Map(this.projects().filter((p) => (this.applied.get(p.id) ?? 0) > read).map((p) => [p.id, p]));
      const merged = list.map((p) => newer.get(p.id) ?? p);
      for (const p of merged) if (!newer.delete(p.id)) this.applied.set(p.id, read);
      this.projects.set([...merged, ...newer.values()]);
    });
  }

  /** Vale o último clique: uma resposta que chega atrasada não tira a pessoa de onde ela já foi. */
  async open(id: string, stage?: StageId): Promise<void> {
    const wanted = click();
    const sameProject = this.openProject()?.id === id;
    if (stage && sameProject) {
      this.leaving({ kind: 'projeto', id, stage }, (view) => {
        const seq = ++this.navigation;
        this.error.set(null);
        this.view.set(view);
        this.pending = { id, seq };
        void this.checkStages();
      }, wanted);
      return;
    }
    this.error.set(null);
    const seq = this.navigation;
    const revision = this.revision;
    const read = ++this.reading;
    // A leitura do projeto aberto vale para ele mesmo que a pessoa desista do pedido.
    const checksThis = () => sameProject && seq === this.navigation && revision === this.revision;
    const current = () => wanted() && (!sameProject || checksThis());
    if (sameProject) this.setVerification('checking');
    try {
      const project = await this.api.projects.open(id);
      if (checksThis()) this.acceptVerifiedProject(project, read);
      if (!current()) return;
      this.leaving({ kind: 'projeto', id, stage: stage ?? landingStage(project.stages) }, (view) => {
        this.navigation++;
        // Só na troca: desistir dela não pode apagar o que a conferência do projeto aberto barrou.
        if (!sameProject) this.acceptVerifiedProject(project, read);
        this.view.set(view);
      }, wanted);
    } catch (error) {
      if (checksThis()) this.setVerification('failed');
      if (current()) this.error.set(errorMessage(error));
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
      const hasRecentRead = [...this.inFlight].some((read) => started - read.started < SLOW_READ_MS);
      if (this.inFlight.size >= 2 || hasRecentRead) {
        this.setVerification('checking');
        return;
      }
      this.pending = undefined;
      const read = { started };
      this.inFlight.add(read);
      await this.refresh(id);
      if (!this.inFlight.delete(read)) return;
    }
  }

  /** Uma leitura atual bem-sucedida recupera as vagas de chamadas antigas que nunca responderam. */
  private acceptVerifiedProject(project: ProjectSummary, read: number): void {
    this.inFlight.clear();
    this.pending = undefined;
    this.setVerification(null);
    this.replace(project, read);
  }

  /** Relê o projeto sem mudar a tela: o estado das etapas muda com as execuções e aprovações. */
  async refresh(id: string): Promise<void> {
    const seq = this.navigation;
    const visible = this.openProject()?.id === id;
    const revision = visible ? ++this.revision : this.revision;
    const read = ++this.reading;
    const current = () => seq === this.navigation && revision === this.revision;
    if (visible) {
      this.pending = undefined;
      this.setVerification('checking');
      this.error.set(null);
    }
    try {
      const project = await this.api.projects.open(id);
      // Quem já foi para outra tela não tem o que liberar, mas a lista ainda ganha com a leitura.
      if (visible && current()) this.acceptVerifiedProject(project, read);
      else this.replace(project, read);
    } catch (error) {
      if (!current()) return;
      if (visible) this.setVerification('failed');
      this.error.set(errorMessage(error));
    }
  }

  async approve(id: string, stage: StageId, by: string): Promise<'avancar' | 'aprovada' | false> {
    if (this.openProject()?.id !== id || this.verification()) return false;
    const seq = this.navigation;
    const revision = this.revision;
    const stayed = stillLast();
    this.error.set(null);
    try {
      const project = await this.api.projects.approve(id, stage, by);
      // Daqui em diante a aprovação está gravada; falta saber se a pessoa ainda quer ir adiante.
      if (this.openProject()?.id !== id) return 'aprovada';
      // A leitura iniciada durante a aprovação pode ter consultado o git antes da nova tag.
      // E quem já clicou para outro lugar não é levado à etapa seguinte.
      if (seq !== this.navigation || revision !== this.revision || !stayed()) {
        void this.refresh(id);
        return 'aprovada';
      }
      this.replace(project);
      return 'avancar';
    } catch (error) {
      if (seq === this.navigation && revision === this.revision) this.error.set(errorMessage(error));
      return false;
    }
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
      this.add(project);
      await this.open(project.id);
    });
  }

  /** Traz de volta uma cópia feita pelo app e abre o projeto. */
  async restoreBackup(dir: string): Promise<boolean> {
    return this.run(async () => {
      const project = await this.api.projects.restoreBackup(dir);
      this.add(project);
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
    const wanted = click();
    // A pergunta vem antes de arquivar: depois, o "não" só deixaria a pessoa num projeto já arquivado.
    const answer = !this.guard || this.guard(wanted);
    if (answer !== true && !(await answer)) return false;
    return this.run(async () => {
      this.replace(await this.api.projects.archive(id));
      this.show({ kind: 'inicio' });
    });
  }

  show(view: View): void {
    this.leaving(view, () => {
      this.navigation++;
      this.setVerification(null);
      this.error.set(null);
      this.view.set(view);
    }, click());
  }

  /** Ficar onde está não perde nada; sair só depois de a guarda deixar, e só para o último pedido. */
  private leaving(next: View, go: (next: View) => void, wanted: () => boolean): void {
    const now = this.view();
    const stays = next.kind === now.kind && (next.kind !== 'projeto' || (now.kind === 'projeto' && next.id === now.id && next.stage === now.stage));
    const answer = stays || !this.guard || this.guard(wanted);
    if (answer === true) go(next);
    else void answer.then((yes) => yes && wanted() && go(next));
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

  private add(project: ProjectSummary): void {
    this.applied.set(project.id, ++this.reading);
    this.projects.update((list) => [...list.filter((p) => p.id !== project.id), project]);
  }

  /** Sem `read`, é a resposta de uma gravação: vale como a mais nova. */
  private replace(project: ProjectSummary, read = ++this.reading): void {
    if (read < (this.applied.get(project.id) ?? 0)) return;
    this.applied.set(project.id, read);
    this.projects.update((list) => list.map((p) => (p.id === project.id ? project : p)));
  }
}
