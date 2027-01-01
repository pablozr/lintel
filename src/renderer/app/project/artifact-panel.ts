import { NgTemplateOutlet } from '@angular/common';
import {
  afterNextRender,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  Injector,
  input,
  linkedSignal,
  type OnInit,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import type { StageDocument, StageId, StageSummary, StageVersion } from '../../../shared/contracts';
import { LINTEL_API } from '../core/api';
import { documentLabel, errorMessage, formatDate, humanizeMeetingIds } from '../core/format';
import { icons } from '../core/icons';
import { blockText, reviewMessage, type ReviewComment } from '../core/review';
import { documentTitle, parseMarkdown } from '../../../shared/markdown';
import { documentPathsByFile, linkedDocument } from '../../../shared/stage-paths';
import { Workspace } from '../core/workspace';
import { ArchitecturePanel } from '../diagram/architecture-panel';
import { CurrentStatePanel } from '../diagram/current-state-panel';
import { MeetingNav } from '../meetings/meeting-nav';
import { MeetingsPanel } from '../meetings/meetings-panel';
import { TranscriptView } from '../meetings/transcript-view';
import { Recorder } from '../meetings/recorder';
import { RoadmapDocument } from '../roadmap/roadmap-document';
import { RoadmapPanel } from '../roadmap/roadmap-panel';
import { MarkdownView, type TimeRef } from './markdown-view';
import { type RequirementsShown, requirementsShown } from './requirements-tab';
import { barView, StageBar } from './stage-bar';
import { blockedBy, StageIntro } from './stage-intro';

type ArchView = 'diagrama' | 'decisoes' | 'texto';

/** O documento da etapa, à esquerda da conversa: os `.md` dela, e as reuniões na Reunião. */
@Component({
  selector: 'app-artifact-panel',
  imports: [NgTemplateOutlet, ArchitecturePanel, CurrentStatePanel, MeetingsPanel, MarkdownView, RoadmapDocument, RoadmapPanel, StageBar, StageIntro, TranscriptView],
  template: `
    @if (bar(); as view) {
      <app-stage-bar
        [view]="view"
        [(approving)]="approving"
        [busy]="busy()"
        [versions]="versions().length"
        [updated]="versions()[0] ? formatDate(versions()[0]!.date) : ''"
        [exported]="exported()"
        [exportable]="!overview()"
        [delivery]="!!delivery()?.hasPhases()"
        [packing]="!!delivery()?.busy()"
        [packaged]="delivery()?.saved() || null"
        [pdfNote]="overview() ? 'O índice do roadmap' : 'O documento aberto'"
        (exportPackage)="delivery()?.pack()"
        (issues)="showIssues()"
        (approve)="approve($event)"
        (exportPdf)="exportPdf(pdfPath())"
        (retry)="ws.refresh(projectId())"
        (history)="history.emit()"
      >
        @if (viewed() === 'arquitetura') {
          <div class="seg" role="group" aria-label="Vista">
            @for (option of archViews; track option.id) {
              <button type="button" [attr.data-testid]="'arch-view-' + option.id" [attr.aria-pressed]="archView() === option.id" (click)="archView.set(option.id)">{{ option.label }}</button>
            }
          </div>
        }
      </app-stage-bar>
    }
    @if (viewed() === 'reunioes') {
      <app-meetings-panel [projectId]="projectId()" [stages]="stages()" (stopped)="reload()">
        <ng-container [ngTemplateOutlet]="corpo" />
      </app-meetings-panel>
    } @else {
      <div class="rolagem" [class.desenhando]="!texto() && archView() === 'diagrama' && !!doc()">
        <div class="folha" [class.larga]="viewed() === 'roadmap' && !!doc()">
          <ng-container [ngTemplateOutlet]="corpo" />
        </div>
      </div>
    }
    <ng-template #corpo>
      @if (reading()) {
        <app-transcript-view />
      } @else {
      @if (viewed() === 'arquitetura') {
        <app-current-state [class.fora]="!!doc() && !texto()" [projectId]="projectId()" [revision]="versions()" [primary]="!doc()" />
      }

      @if (doc(); as d) {
        <article class="doc" data-testid="artifact-doc">
          <ng-template #arquivo>
            @if (docs().length > 1) {
              <select class="input arquivo" [class.fora]="!texto()" aria-label="Arquivo" (change)="selected.set($any($event.target).value || null)">
                @if (viewed() === 'roadmap') {
                  <option value="" [selected]="overview()">Visão geral</option>
                }
                @for (option of docs(); track option.path) {
                  <option [value]="option.path" [selected]="!overview() && option.path === d.path">{{ optionLabel(option) }}</option>
                }
              </select>
            }
          </ng-template>
          <!-- No Roadmap o seletor vem antes do título: um título em duas linhas não o tira do lugar. -->
          @if (viewed() === 'roadmap') {
            <ng-container [ngTemplateOutlet]="arquivo" />
          }
          <h2 #titulo class="doc-title" tabindex="-1" [class.fora]="!texto()" [title]="d.path">{{ overview() ? overviewTitle() : d.title }}</h2>
          @if (viewed() === 'arquitetura') {
            <app-architecture-panel class="dados" [shown]="archView()" [projectId]="projectId()" [revision]="versions()" (requirement)="requirement.emit($event)" />
          }
          @if (viewed() === 'requisitos' && pending(); as text) {
            <div class="aviso" data-testid="pending-notice">
              <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="icons.alert" /></svg>
              <span>{{ text }}</span>
              <button class="btn" (click)="resolvePending.emit()">Resolver</button>
            </div>
          }
          @if (viewed() !== 'roadmap') {
            <ng-container [ngTemplateOutlet]="arquivo" />
          }
          @if (viewed() === 'roadmap') {
            <app-roadmap-panel [shown]="overview()" [projectId]="projectId()" [revision]="versions()" [canAsk]="reviewable()" (ask)="reviewed.emit($event)" (requirement)="requirement.emit($event)" (file)="openFile($event)" (time)="openTime($event)" />
          }
          @if (viewed() === 'roadmap' && !overview()) {
            <app-roadmap-document
              [blocks]="d.blocks"
              [docs]="docs()"
              [resolve]="resolve"
              [comments]="reviewable()"
              [marked]="marked()"
              (document)="openDocument($event)"
              (requirement)="requirement.emit($event)"
              (time)="openTime($event)"
              (comment)="addComment($event)"
            />
          } @else if (!overview()) {
            <app-markdown-view
              [class.fora]="!texto()"
              [blocks]="d.blocks"
              [times]="!!notesOf() || viewed() === 'requisitos'"
              [resolve]="resolve"
              (document)="openDocument($event)"
              [comments]="reviewable()"
              [marked]="marked()"
              (time)="openTime($event)"
              (comment)="addComment($event)"
            />
          }
        </article>
      } @else if (loaded() && viewed() !== 'reunioes') {
        <app-stage-intro [stages]="stages()" [stage]="viewed()" [blocked]="blocked()" (openStage)="openStage.emit($event)">
          @if (reviewable()) {
            <button class="btn" [class.btn-primary]="!blocked()" data-testid="stage-generate" (click)="generate.emit()">
              Gerar {{ viewed() === 'roadmap' ? 'roadmap' : stageLabel().toLowerCase() }}
            </button>
          }
        </app-stage-intro>
        @if (viewed() === 'roadmap') {
          <app-roadmap-panel [projectId]="projectId()" [revision]="versions()" [canAsk]="reviewable()" (ask)="reviewed.emit($event)" />
        }
        @if (viewed() === 'arquitetura') {
          <app-architecture-panel [projectId]="projectId()" [revision]="versions()" (requirement)="requirement.emit($event)" />
        }
      }
      }
    </ng-template>

    @if (reviewable() && review().length) {
      <section class="revisao" data-testid="review" aria-label="Revisão">
        <div class="cabeca">
          <span class="caption">Revisão · {{ review().length }}</span>
          <span class="caption dica">Os comentários vão juntos para o agente da etapa.</span>
          <button class="btn btn-ghost" (click)="discardReview()">Descartar</button>
          <button class="btn btn-primary" data-testid="review-send" [disabled]="!reviewReady()" (click)="sendReview()">
            Enviar revisão
          </button>
        </div>
        <div class="itens">
          @for (c of review(); track c.path + '#' + c.block) {
            <div class="item">
              <div class="corpo">
                <p class="trecho" [title]="c.excerpt">{{ humanize(c.excerpt) }}</p>
                <textarea
                  class="input nota"
                  data-testid="review-note"
                  rows="2"
                  placeholder="O que mudar aqui? Ctrl+Enter envia a revisão"
                  [attr.data-review]="c.path + '#' + c.block"
                  [value]="c.note"
                  (input)="setNote(c, $any($event.target).value)"
                  (keydown.control.enter)="sendReview()"
                ></textarea>
              </div>
              <button class="btn btn-ghost icone" title="Tirar o comentário" aria-label="Tirar o comentário" (click)="removeComment(c)">
                <svg viewBox="0 0 24 24"><path [attr.d]="icons.x" /></svg>
              </button>
            </div>
          }
        </div>
      </section>
    }

  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      min-height: 0;
      /* Em janela estreita e muito ampliada a barra da etapa toma a altura toda: a coluna rola em vez de cortar. */
      overflow: auto;
      background: var(--surface);
    }
    .rolagem {
      flex: 1;
      min-height: 160px;
      overflow-y: auto;
    }
    /* Largura de leitura: o documento não estica com a coluna. */
    .folha {
      max-width: 720px;
      margin: 0 auto;
      padding: 40px clamp(16px, 4vw, 44px) 64px;
      display: flex;
      flex-direction: column;
      gap: var(--space-6);
    }
    .folha.larga {
      max-width: 1040px;
    }
    /* O lugar da barra de rolagem fica guardado: uma página curta não empurra a coluna. */
    .rolagem:has(> .larga) {
      scrollbar-gutter: stable;
    }
    /* As decisões e os fatos da fase descem para a coluna de leitura, que volta à largura de um documento. */
    @media (max-width: 1240px) {
      .folha.larga {
        max-width: 808px;
      }
    }
    /* No Roadmap o documento já abre pela visão geral: trocar de arquivo é o caminho secundário. */
    .larga .arquivo {
      width: 100%;
      max-width: 320px;
      height: 28px;
      text-overflow: ellipsis;
      border-color: var(--hair);
      background-color: transparent;
      color: var(--text-muted);
    }
    .doc-title {
      margin-bottom: var(--space-6);
    }
    .doc {
      --md-secao: 600 20px/28px var(--font-sans);
      --md-item: 600 16px/24px var(--font-sans);
    }
    .dados {
      margin-bottom: 40px;
    }
    .fora {
      display: none;
    }
    /* O diagrama ocupa a área toda, sem a coluna de leitura. A base são os controles, 160px de desenho, o rodapé em duas linhas e a dos pontos a corrigir. */
    .desenhando {
      display: flex;
      flex: 1 0 376px;
      flex-direction: column;
    }
    .desenhando .folha {
      flex: 1 0 auto;
      width: 100%;
      max-width: none;
      height: 100%;
      min-height: 0;
      padding: 0;
      gap: 0;
    }
    .desenhando .doc,
    .desenhando .dados {
      display: flex;
      flex-direction: column;
      flex: 1;
      min-height: 0;
      margin: 0;
    }
    .seg {
      align-self: center; /* o global alinha no topo */
      gap: 2px;
      background: var(--hover);
    }
    .aviso {
      display: flex;
      align-items: center;
      gap: var(--space-3);
      margin-bottom: var(--space-4);
      padding: var(--space-2) var(--space-2) var(--space-2) var(--space-3);
      border-radius: var(--radius-lg);
      background: var(--hover);
      font: var(--font-ui);
    }
    .aviso .icon {
      flex: none;
      color: var(--warning);
    }
    .aviso span {
      flex: 1;
    }
    .aviso .btn {
      flex: none;
    }
    .arquivo {
      margin-bottom: var(--space-4);
    }
    .revisao {
      /* Encolhe antes de o documento ou o diagrama perderem a altura mínima: só ela rola, não a coluna também. */
      flex: 0 1 auto;
      min-height: 120px;
      display: flex;
      flex-direction: column;
      max-height: 45%;
      border-top: 1px solid var(--hair);
      padding: var(--space-2) var(--space-6) var(--space-3);
    }
    .cabeca {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      min-height: 32px;
    }
    .cabeca .dica {
      flex: 1;
      color: var(--text-subtle);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .itens {
      overflow-y: auto;
    }
    .item {
      display: flex;
      align-items: flex-start;
      gap: var(--space-2);
      padding: var(--space-2) 0;
      border-top: 1px solid var(--hair);
    }
    .corpo {
      flex: 1;
      min-width: 0;
    }
    .trecho {
      margin: 0 0 6px;
      font: var(--font-caption);
      color: var(--text-muted);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .nota {
      height: auto;
      padding: 6px var(--space-3);
      resize: vertical;
    }
  `,
})
export class ArtifactPanel implements OnInit {
  private readonly api = inject(LINTEL_API);
  protected readonly ws = inject(Workspace);
  private readonly nav = inject(MeetingNav);
  private readonly recorder = inject(Recorder);
  protected readonly icons = icons;
  protected readonly formatDate = formatDate;
  protected readonly humanize = humanizeMeetingIds;

  readonly projectId = input.required<string>();
  readonly stages = input.required<StageSummary[]>();
  /** Etapa aberta na conversa; o painel começa nela. */
  readonly viewed = input.required<StageId>();
  /** Sobe quando a etapa pode ter mudado no disco (uma execução terminou). */
  readonly revision = input(0);
  /** O que há por resolver nos requisitos, quando a aba Pendências não está na tela. */
  readonly pending = input<string | null>(null);
  readonly resolvePending = output<void>();

  protected readonly docs = signal<StageDocument[]>([]);
  /** Antes da primeira leitura não se sabe se a etapa tem documento: dizer que não tem faria a tela piscar. */
  readonly loaded = signal(false);
  readonly versions = signal<StageVersion[]>([]);
  protected readonly selected = signal<string | null>(null);
  readonly busy = signal(false);
  /** A última volta gravou a versão nova, mesmo que a releitura tenha falhado. */
  readonly restored = signal(false);
  /** O campo "Quem aprovou?" aberto no lugar do botão. */
  protected readonly approving = signal(false);
  /** Onde o último PDF desta etapa foi salvo. */
  protected readonly exported = signal<string | null>(null);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  /**
   * Os comentários da revisão em lote, por `projeto/etapa`: sobrevivem à troca de etapa enquanto o
   * app está aberto e saem quando a revisão é enviada.
   */
  private readonly reviews = signal<ReadonlyMap<string, readonly ReviewComment[]>>(new Map());
  private readonly reviewKey = computed(() => `${this.projectId()}/${this.viewed()}`);
  protected readonly review = computed(() => this.reviews().get(this.reviewKey()) ?? []);
  protected readonly reviewReady = computed(() => this.review().some((c) => c.note.trim()));
  /** Só a etapa aberta na conversa recebe revisão: é o agente dela que vai ajustar o documento. */
  protected readonly reviewable = computed(() => this.viewed() !== 'reunioes');
  protected readonly marked = computed(() => {
    const path = this.doc()?.path;
    return this.review().flatMap((c) => (c.path === path ? [c.block] : []));
  });
  /** Uma mensagem pronta (a revisão, o pedido do roadmap) para a conversa da etapa enviar. */
  readonly reviewed = output<string>();
  /** "Versão N" na barra: o Histórico mora no painel à direita. */
  readonly history = output<void>();
  /** Um requisito citado pelo documento: ele é mostrado nas Fontes. */
  readonly requirement = output<string>();
  /** "Gerar" da etapa sem documento: quem escreve o pedido é a conversa. */
  readonly generate = output<void>();
  /** A etapa vazia leva à anterior, que falta aprovar. */
  readonly openStage = output<StageId>();
  /** A etapa acabou de ser aprovada nesta tela. */
  readonly approved = output<StageId>();

  /** O estado da etapa mostrada e a aprovação dela, que vale só na versão atual (ADR-0011). */
  protected readonly status = computed(() => this.stages().find((s) => s.id === this.viewed())?.status);
  protected readonly approval = computed(() => {
    if (this.ws.verification()) return null;
    const status = this.status();
    return status === 'aprovada' || status === 'desatualizada' ? (this.versions()[0]?.approval ?? null) : null;
  });

  /** A barra fixa do documento na tela; lendo uma reunião, ela sai. */
  protected readonly bar = computed(() => {
    if (!this.doc() || this.reading()) return null;
    const stages = this.stages();
    const at = stages.findIndex((s) => s.id === this.viewed());
    const recording = this.recorder.state();
    return barView({
      stage: this.viewed(),
      status: this.status(),
      behind: !!stages[at]?.behind,
      next: stages[at + 1],
      hasDocument: true,
      approval: this.approval(),
      verification: this.ws.verification(),
      recording: this.recorder.projectId() === this.projectId() && (recording === 'gravando' || recording === 'parando'),
      comments: this.review().length,
      busy: this.busy(),
    });
  });

  protected readonly archViews: { id: ArchView; label: string }[] = [
    { id: 'diagrama', label: 'Diagrama' },
    { id: 'decisoes', label: 'Decisões' },
    { id: 'texto', label: 'Texto' },
  ];
  /** A vista da Arquitetura: volta ao Diagrama a cada etapa ou projeto aberto. */
  readonly archView = linkedSignal({
    source: () => [this.projectId(), this.viewed()],
    computation: (): ArchView => 'diagrama',
  });
  /** O texto do documento está na tela: sempre, menos nas outras vistas da Arquitetura. */
  protected readonly texto = computed(() => this.viewed() !== 'arquitetura' || this.archView() === 'texto');
  private readonly architecture = viewChild(ArchitecturePanel);
  readonly item = computed(() => this.architecture()?.item() ?? null);

  textOf(id: string): string {
    return this.architecture()?.textOf(id) ?? '';
  }

  closeItem(refocus = false): void {
    this.architecture()?.closeItem(refocus);
  }

  /** Conferindo as aprovações, a situação da etapa anterior ainda pode mudar: não se cobra nada. */
  protected readonly blocked = computed(() => (this.ws.verification() ? null : blockedBy(this.stages(), this.viewed())));
  protected readonly stageLabel = computed(() => this.stages().find((s) => s.id === this.viewed())?.label ?? '');
  /** O Roadmap abre pela visão geral (fases e ADRs); os documentos vêm quando se escolhe um. */
  protected readonly overview = computed(() => this.viewed() === 'roadmap' && !this.docs().some((d) => d.path === this.selected()));
  protected readonly doc = computed(() => {
    const docs = this.docs();
    const doc = docs.find((d) => d.path === this.selected()) ?? docs[0];
    if (!doc) return null;
    const blocks = parseMarkdown(doc.content);
    const title = documentTitle(blocks);
    const label = documentLabel(doc.path);
    return { path: doc.path, label, title: title ? humanizeMeetingIds(title) : label, blocks: title ? blocks.slice(1) : blocks };
  });

  /** Uma reunião aberta para ler neste projeto: a transcrição toma o lugar da lista. */
  protected readonly reading = computed(() => {
    const reading = this.nav.reading();
    return reading?.projectId === this.projectId() && this.viewed() === 'reunioes' ? reading : null;
  });
  /**
   * A reunião do documento aberto, cujos tempos levam ao trecho do áudio: as notas
   * (`<reunião>/notas.md`) e a ata dela (`<reunião>.md` na etapa Ata).
   */
  protected readonly notesOf = computed(() => {
    const path = this.doc()?.path;
    if (!path) return null;
    if (this.viewed() === 'reunioes') return /^([^/]+)\/notas\.md$/.exec(path)?.[1] ?? null;
    if (this.viewed() === 'ata') return /^(\d{4}-\d{2}-\d{2}-\d{4}(?:-\d+)?)\.md$/.exec(path)?.[1] ?? null;
    return null;
  });

  /** A tela em volta pergunta pelos requisitos antes de este painel receber `projectId` e `viewed`. */
  private readonly ready = signal(false);
  private readonly requirementsNow = linkedSignal<Parameters<typeof requirementsShown>[0], RequirementsShown | null>({
    source: () => ({
      key: `${this.projectId()}/${this.viewed()}`,
      viewed: this.viewed(),
      loaded: this.loaded(),
      hasDocument: !!this.doc(),
      versions: this.versions(),
    }),
    computation: (state, previous) => requirementsShown(state, previous?.value ?? null),
  });
  /** Onde a aba Pendências existe. */
  readonly requirements = computed(() => (this.ready() ? this.requirementsNow() : null));

  constructor() {
    effect(() => {
      this.projectId();
      this.viewed();
      untracked(() => {
        this.approving.set(false);
        this.exported.set(null);
        this.docs.set([]);
        this.loaded.set(false);
        this.versions.set([]);
        this.selected.set(null);
      });
    });
    effect(() => {
      this.projectId();
      this.viewed();
      this.revision();
      untracked(() => this.reload());
    });
  }

  ngOnInit(): void {
    this.ready.set(true);
  }

  /** Um tempo do documento: o da reunião citada antes dele (origem de requisito) ou o da reunião do documento. */
  openTime(ref: TimeRef): void {
    const meetingId = ref.meeting ?? this.notesOf();
    if (meetingId) this.nav.open(this.projectId(), meetingId, ref.seconds);
  }

  private readonly pathsByFile = computed(() => documentPathsByFile(this.viewed(), this.docs()));

  /** O documento a que um link do documento aberto leva, se for um desta etapa. */
  protected readonly resolve = (href: string): string | null => {
    const from = this.doc()?.path;
    return from ? linkedDocument(this.viewed(), from, href, this.pathsByFile()) : null;
  };

  /** Fase e ADR pelo título do documento: o nome do arquivo perde acento, maiúscula e hífen. */
  protected optionLabel(doc: StageDocument): string {
    const title = /^(adr\/\d|fase-)/.test(doc.path) ? /^# (.+)$/m.exec(doc.content)?.[1] : null;
    return title?.replace(/^(\d{4})\. /, 'ADR $1: ') ?? documentLabel(doc.path);
  }

  private readonly heading = viewChild<ElementRef<HTMLElement>>('titulo');

  /** Por botão ou link, que some com a página de antes: o foco vai para o título da que abriu. */
  protected openDocument(path: string): void {
    this.selected.set(path);
    afterNextRender(() => this.heading()?.nativeElement.focus({ preventScroll: true }), { injector: this.injector });
    // Na Reunião rola a lista, o lado dela ou os dois juntos, conforme a largura.
    this.host.nativeElement.querySelectorAll('.rolagem:not(.lista)').forEach((el) => el.scrollTo({ top: 0 }));
  }

  /** O mesmo, pelo caminho a partir da raiz do projeto. */
  protected openFile(file: string): void {
    const path = this.pathsByFile().get(file);
    if (path !== undefined) this.openDocument(path);
  }

  protected reload(): void {
    const id = this.projectId();
    const stage = this.viewed();
    void this.ws.run(async () => {
      const [docs, versions] = await Promise.all([
        this.api.projects.documents(id, stage),
        this.api.projects.history(id, stage),
      ]);
      if (id !== this.projectId() || stage !== this.viewed()) return;
      this.docs.set(docs);
      this.loaded.set(true);
      this.versions.set(versions);
    });
  }

  /** Comentar um bloco abre o campo dele na revisão; o bloco já comentado só ganha o foco. */
  protected addComment(block: number): void {
    const doc = this.doc();
    const target = doc?.blocks[block];
    if (!doc || !target) return;
    if (!this.review().some((c) => c.path === doc.path && c.block === block))
      this.setReview([...this.review(), { path: doc.path, block, excerpt: blockText(target), note: '' }]);
    const key = `${doc.path}#${block}`;
    afterNextRender(
      () => this.host.nativeElement.querySelector<HTMLTextAreaElement>(`[data-review="${CSS.escape(key)}"]`)?.focus(),
      { injector: this.injector },
    );
  }

  protected setNote(comment: ReviewComment, note: string): void {
    this.setReview(this.review().map((c) => (c === comment ? { ...c, note } : c)));
  }

  protected removeComment(comment: ReviewComment): void {
    this.setReview(this.review().filter((c) => c !== comment));
  }

  protected discardReview(): void {
    this.setReview([]);
  }

  protected sendReview(): void {
    if (!this.reviewable() || !this.reviewReady()) return;
    this.reviewed.emit(reviewMessage(this.review(), documentLabel));
    this.setReview([]);
  }

  private setReview(comments: readonly ReviewComment[]): void {
    const key = this.reviewKey();
    this.reviews.update((all) => {
      const next = new Map(all);
      if (comments.length) next.set(key, comments);
      else next.delete(key);
      return next;
    });
  }

  /** Volta a etapa a uma versão, gravando uma nova. O segundo clique, com a primeira em voo, não grava. */
  async restore(version: StageVersion): Promise<void> {
    if (this.busy()) return;
    const id = this.projectId();
    const stage = this.viewed();
    this.busy.set(true);
    this.restored.set(false);
    let written = false;
    const restored = await this.ws.run(async () => {
      try {
        const versions = await this.api.projects.restore(id, stage, version.hash);
        written = true;
        if (id !== this.projectId() || stage !== this.viewed()) return;
        this.versions.set(versions);
        const docs = await this.api.projects.documents(id, stage);
        if (id !== this.projectId() || stage !== this.viewed()) return;
        this.docs.set(docs);
      } catch (error) {
        const notice = written
          ? 'A versão voltou, mas não deu para reler o documento. Abra outra etapa e volte para ver.'
          : 'Não deu para voltar a esta versão.';
        throw new Error(`${notice} ${errorMessage(error)}`, { cause: error });
      }
    });
    // O `refresh` começa limpando o erro; o aviso da falha volta depois dele.
    const failure = restored ? null : this.ws.error();
    await this.ws.refresh(id);
    if (failure && id === this.projectId()) this.ws.error.set(failure);
    this.restored.set(written);
    this.busy.set(false);
  }

  /** Um item saiu da mudança: há uma versão nova do documento, e o estado da etapa pode ter mudado. */
  changeWithdrawn(): void {
    this.reload();
    void this.ws.refresh(this.projectId());
  }

  /** O título da visão geral é o do índice (`Roadmap de <projeto>`), quando ele existe. */
  protected readonly overviewTitle = computed(() => {
    const index = this.docs().find((d) => d.path === 'README.md');
    return (index && documentTitle(parseMarkdown(index.content))) || this.stageLabel();
  });

  /** O Roadmap na tela, que entrega o pacote e as issues. */
  private readonly roadmap = viewChild(RoadmapPanel);
  protected readonly delivery = computed(() => (this.viewed() === 'roadmap' && this.doc() ? this.roadmap() : undefined));

  /** A visão geral não é um arquivo: o PDF dela é o índice, e se ele faltar é melhor o erro que outro documento. */
  protected pdfPath(): string {
    return this.overview() ? 'README.md' : this.doc()!.path;
  }

  protected showIssues(): void {
    this.selected.set(null);
    this.roadmap()?.showIssues();
  }

  protected async exportPdf(path: string): Promise<void> {
    const id = this.projectId();
    const stage = this.viewed();
    this.busy.set(true);
    this.exported.set(null);
    await this.ws.run(async () => {
      const file = await this.api.artifacts.exportPdf(id, stage, path);
      if (id === this.projectId() && stage === this.viewed()) this.exported.set(file);
    });
    this.busy.set(false);
  }

  protected async approve(by: string): Promise<void> {
    // Enter repetido no campo não aprova outra vez.
    if (!by.trim() || this.busy()) return;
    const id = this.projectId();
    const stage = this.viewed();
    this.busy.set(true);
    const done = await this.ws.approve(id, stage, by);
    this.busy.set(false);
    if (!done) return;
    // Quem já saiu desta etapa não tem campo para fechar aqui.
    if (done === 'aprovada' && (id !== this.projectId() || stage !== this.viewed())) return;
    this.approving.set(false);
    this.reload();
    if (done === 'avancar') this.approved.emit(stage);
  }
}
