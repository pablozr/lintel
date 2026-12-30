import {
  afterNextRender,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  Injector,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import type { DiffFile, StageDocument, StageId, StageSummary, StageVersion } from '../../../shared/contracts';
import { LINTEL_API } from '../core/api';
import { documentLabel, formatDate, humanizeMeetingIds } from '../core/format';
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
import { ChangePanel } from '../requirements/change-panel';
import { AgendaPanel } from '../requirements/agenda-panel';
import { CoveragePanel } from '../requirements/coverage-panel';
import { RoadmapPanel } from '../roadmap/roadmap-panel';
import { MarkdownView, type TimeRef } from './markdown-view';
import { VersionDiff } from './version-diff';

/** Quantas etapas anteriores ficam à mão para consulta. */
const SOURCES = 2;

/** O documento da etapa, à esquerda da conversa: os `.md` dela, as reuniões na Reunião e as versões. */
@Component({
  selector: 'app-artifact-panel',
  imports: [AgendaPanel, ArchitecturePanel, ChangePanel, CoveragePanel, CurrentStatePanel, MeetingsPanel, MarkdownView, RoadmapPanel, TranscriptView, VersionDiff],
  template: `
    <div class="rolagem">
      <div class="folha">
      @if (sources().length) {
        <nav class="consulta" aria-label="Consultar etapas anteriores">
          <span>Consultar</span>
          @for (source of sources(); track source.id) {
            <button [class.ativa]="source.id === shown()" [attr.aria-pressed]="source.id === shown()" (click)="shown.set(source.id)">
              {{ source.label }}
            </button>
          }
          @if (shown() !== viewed()) {
            <button class="volta" (click)="shown.set(viewed())">Voltar a {{ viewedLabel() }}</button>
          }
        </nav>
      }
      @if (reading()) {
        <app-transcript-view />
      } @else if (comparing(); as c) {
        <app-version-diff [files]="c.files" [hash]="c.version.hash" [title]="humanize(c.version.message)" (closed)="comparing.set(null)" />
      } @else {
      @if (shown() === 'reunioes') {
        <app-meetings-panel [projectId]="projectId()" (stopped)="reload()" />
      }

      @if (shown() === 'arquitetura') {
        <app-current-state [projectId]="projectId()" [revision]="versions()" [primary]="!doc()" />
      }

      @if (doc(); as d) {
        <article class="doc" data-testid="artifact-doc">
          <h2 class="doc-title">{{ overview() ? stageLabel() : d.title }}</h2>
          <p class="meta" [title]="d.path">
            <span class="quando">
              @if (versions()[0]; as last) {
                Versão {{ versions().length }} · atualizada {{ formatDate(last.date) }}
              }
            </span>
            @if (exported(); as file) {
              <span data-testid="pdf-saved" [title]="file">PDF salvo</span>
            }
            @if (!overview()) {
              <button class="btn btn-ghost" data-testid="export-pdf" [disabled]="busy()" (click)="exportPdf(d.path)">Exportar PDF</button>
            }
          </p>
          <div class="aprovacao" data-testid="approval" [class.feita]="approval() && status() !== 'desatualizada'" [class.velha]="status() === 'desatualizada'">
            @if (ws.verification() === 'checking') {
              <span>Conferindo aprovações…</span>
            } @else if (ws.verification()) {
              <span>{{ ws.verification() === 'slow' ? 'A conferência está demorando.' : 'Não foi possível conferir as aprovações.' }}</span>
              <button class="btn" (click)="ws.refresh(projectId())">Tentar de novo</button>
            } @else if (approving()) {
              <input
                class="input"
                data-testid="approver-input"
                placeholder="Quem aprovou? Enter confirma"
                aria-label="Quem aprovou"
                [disabled]="busy()"
                (keydown.enter)="approve(approver.value)"
                (keydown.escape)="approving.set(false)"
                #approver
              />
              <button class="btn btn-ghost" (click)="approving.set(false)">Cancelar</button>
              <button class="btn btn-primary" [disabled]="busy()" (click)="approve(approver.value)">Aprovar</button>
            } @else if (approval(); as a) {
              @if (status() === 'desatualizada') {
                <svg class="icon" viewBox="0 0 24 24"><path [attr.d]="icons.alert" /></svg>
                <span>Uma etapa anterior mudou depois da aprovação de {{ a.by }}. Atualize o documento e aprove de novo.</span>
              } @else {
                <svg class="icon" viewBox="0 0 24 24"><path [attr.d]="icons.check" /></svg>
                <span>Aprovada por {{ a.by }}, {{ formatDate(a.date) }}</span>
              }
            } @else {
              @if (review().length) {
                <span>Há {{ review().length === 1 ? '1 comentário' : review().length + ' comentários' }} por enviar. Envie antes de aprovar.</span>
              } @else {
                <span>Leia e aprove para a próxima etapa partir desta versão.</span>
              }
              <button class="btn" [class.btn-primary]="!review().length" [class.btn-ghost]="review().length" data-testid="approve" [disabled]="busy()" (click)="approving.set(true)">
                Marcar como aprovado
              </button>
            }
          </div>
          @if (shown() === 'arquitetura') {
            <app-architecture-panel class="dados" [projectId]="projectId()" [revision]="versions()" (requirement)="openRequirement($event)" />
          }
          @if (shown() === 'requisitos') {
            <app-change-panel [projectId]="projectId()" [revision]="versions()" [locked]="status() === 'rodando'" (changed)="changeWithdrawn()" (time)="openTime($event)" />
            <app-coverage-panel [projectId]="projectId()" [revision]="versions()" [canAsk]="reviewable()" (ask)="reviewed.emit($event)" (time)="openTime($event)" />
            <app-agenda-panel [projectId]="projectId()" [revision]="versions()" (time)="openTime($event)" />
          }
          @if (docs().length > 1) {
            <select class="input arquivo" aria-label="Arquivo" (change)="selected.set($any($event.target).value || null)">
              @if (shown() === 'roadmap') {
                <option value="" [selected]="overview()">Visão geral</option>
              }
              @for (option of docs(); track option.path) {
                <option [value]="option.path" [selected]="!overview() && option.path === d.path">{{ optionLabel(option) }}</option>
              }
            </select>
          }
          @if (overview()) {
            <app-roadmap-panel [projectId]="projectId()" [revision]="versions()" [canAsk]="reviewable()" (ask)="reviewed.emit($event)" (requirement)="openRequirement($event)" (file)="openFile($event)" (time)="openTime($event)" />
          } @else {
            <app-markdown-view
              [blocks]="d.blocks"
              [times]="!!notesOf() || shown() === 'requisitos' || shown() === 'roadmap'"
              [resolve]="resolve"
              (document)="openDocument($event)"
              [comments]="reviewable()"
              [marked]="marked()"
              (time)="openTime($event)"
              (comment)="addComment($event)"
            />
          }
        </article>
      } @else if (loaded() && shown() !== 'reunioes') {
        <div class="vazio">
          <h2 class="titulo-vazio">{{ stageLabel() }} ainda sem documento</h2>
          <p>Peça na conversa ao lado; o que o agente escrever aparece aqui.</p>
        </div>
        @if (shown() === 'roadmap') {
          <app-roadmap-panel [projectId]="projectId()" [revision]="versions()" [canAsk]="reviewable()" (ask)="reviewed.emit($event)" />
        }
        @if (shown() === 'arquitetura') {
          <app-architecture-panel [projectId]="projectId()" [revision]="versions()" (requirement)="openRequirement($event)" />
        }
      }
      }
      </div>
    </div>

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

    <details class="versoes">
      <summary class="caption">
        <svg class="icon" viewBox="0 0 24 24"><path [attr.d]="icons.history" /></svg>
        Versões · {{ versions().length }}
      </summary>
      <div class="lista">
        @for (version of versions(); track version.hash; let first = $first; let i = $index) {
          <div class="versao" data-testid="stage-version">
            <span class="numero" [title]="formatDate(version.date) + ' · commit ' + version.hash.slice(0, 7)">Versão {{ versions().length - i }}</span>
            <span class="msg" [title]="version.message">{{ humanize(version.message) }}</span>
            @if (version.approval; as a) {
              <span class="caption" [title]="'Aprovada por ' + a.by + ', ' + formatDate(a.date)">aprovada</span>
            }
            <button
              class="btn btn-ghost"
              data-testid="version-diff"
              [disabled]="busy()"
              (click)="compare(version)"
            >
              Mudanças
            </button>
            @if (first) {
              <span class="caption">atual</span>
            } @else {
              <button class="btn btn-ghost" [disabled]="busy()" title="Volta o documento a esta versão; a atual continua no histórico" (click)="restore(version)">
                Restaurar
              </button>
            }
          </div>
        } @empty {
          <p class="caption">Nenhuma versão ainda.</p>
        }
      </div>
    </details>
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      min-height: 0;
      background: var(--surface);
    }
    .consulta {
      display: flex;
      align-items: center;
      gap: 2px;
      min-width: 0;
      font: var(--font-caption);
      font-weight: 400;
      color: var(--text-subtle);
    }
    .consulta > span {
      margin-right: var(--space-1);
    }
    .consulta button {
      height: 26px;
      padding: 0 var(--space-2);
      border: 0;
      border-radius: var(--radius-md);
      background: transparent;
      color: var(--text-muted);
      font: var(--font-caption);
      white-space: nowrap;
      cursor: pointer;
    }
    .consulta button:hover {
      color: var(--text);
      --text-subtle: var(--text-muted);
      background: var(--hover);
    }
    .consulta .volta {
      margin-left: auto;
      margin-right: -8px;
    }
    .consulta button.ativa {
      color: var(--text);
      --text-subtle: var(--text-muted);
      background: var(--selected);
    }
    .rolagem {
      flex: 1;
      overflow-y: auto;
    }
    /* Largura de leitura: o documento não estica com a coluna. */
    .folha {
      max-width: 720px;
      margin: 0 auto;
      padding: 28px 44px 64px;
      display: flex;
      flex-direction: column;
      gap: var(--space-6);
    }
    .dados {
      margin-bottom: 40px;
    }
    .meta {
      display: flex;
      align-items: center;
      gap: var(--space-3);
      margin: 6px 0 var(--space-4);
      font: var(--font-caption);
      font-weight: 400;
      color: var(--text-subtle);
    }
    .meta .quando {
      flex: 1;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .meta .btn {
      flex: none;
      margin-right: -10px;
    }
    .arquivo {
      margin-bottom: var(--space-4);
    }
    /* O portão humano: sempre no mesmo lugar, antes do texto. */
    .aprovacao {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      min-height: 48px;
      margin-bottom: var(--space-6);
      padding: var(--space-2) var(--space-2) var(--space-2) 14px;
      border-radius: var(--radius-lg);
      --text-subtle: var(--text-muted);
      background: var(--hover);
      font: var(--font-ui);
      color: var(--text-muted);
    }
    .aprovacao > span {
      flex: 1;
    }
    .aprovacao .btn {
      flex: none;
    }
    .aprovacao .input {
      flex: 1;
      margin-left: -6px;
    }
    .aprovacao.feita {
      background: var(--accent-subtle);
      color: var(--accent-ink);
    }
    .aprovacao.velha {
      color: var(--warning);
    }
    .vazio {
      margin-top: 72px;
      color: var(--text-muted);
    }
    .vazio h2 {
      color: var(--text);
    }
    .vazio p {
      margin: var(--space-2) 0 0;
    }
    .revisao {
      flex: none;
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
    .versoes {
      flex: none;
      border-top: 1px solid var(--hair);
      padding: var(--space-2) var(--space-6);
    }
    .versoes summary {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      height: 28px;
      cursor: pointer;
      list-style: none;
    }
    .lista {
      max-height: 200px;
      overflow-y: auto;
    }
    .versao {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      min-height: 32px;
      border-top: 1px solid var(--hair);
    }
    .numero {
      flex: none;
      font: var(--font-caption);
      color: var(--text-muted);
      font-variant-numeric: tabular-nums;
    }
    .msg {
      flex: 1;
      font: var(--font-caption);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  `,
})
export class ArtifactPanel {
  private readonly api = inject(LINTEL_API);
  protected readonly ws = inject(Workspace);
  private readonly nav = inject(MeetingNav);
  protected readonly icons = icons;
  protected readonly formatDate = formatDate;
  protected readonly humanize = humanizeMeetingIds;

  readonly projectId = input.required<string>();
  readonly stages = input.required<StageSummary[]>();
  /** Etapa aberta na conversa; o painel começa nela. */
  readonly viewed = input.required<StageId>();
  /** Sobe quando a etapa pode ter mudado no disco (uma execução terminou). */
  readonly revision = input(0);

  protected readonly shown = signal<StageId>('reunioes');
  protected readonly docs = signal<StageDocument[]>([]);
  /** Antes da primeira leitura não se sabe se a etapa tem documento: dizer que não tem faria a tela piscar. */
  protected readonly loaded = signal(false);
  protected readonly versions = signal<StageVersion[]>([]);
  protected readonly selected = signal<string | null>(null);
  protected readonly busy = signal(false);
  /** O campo "Quem aprovou?" aberto no lugar do botão. */
  protected readonly approving = signal(false);
  /** As mudanças de uma versão, mostradas no lugar do documento. */
  protected readonly comparing = signal<{ version: StageVersion; files: DiffFile[] } | null>(null);
  /** Onde o último PDF desta etapa foi salvo. */
  protected readonly exported = signal<string | null>(null);
  private readonly approver = viewChild<ElementRef<HTMLInputElement>>('approver');
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  /**
   * Os comentários da revisão em lote, por `projeto/etapa`: sobrevivem à troca de etapa enquanto o
   * app está aberto e saem quando a revisão é enviada.
   */
  private readonly reviews = signal<ReadonlyMap<string, readonly ReviewComment[]>>(new Map());
  private readonly reviewKey = computed(() => `${this.projectId()}/${this.shown()}`);
  protected readonly review = computed(() => this.reviews().get(this.reviewKey()) ?? []);
  protected readonly reviewReady = computed(() => this.review().some((c) => c.note.trim()));
  /** Só a etapa aberta na conversa recebe revisão: é o agente dela que vai ajustar o documento. */
  protected readonly reviewable = computed(() => this.shown() === this.viewed() && this.shown() !== 'reunioes');
  protected readonly marked = computed(() => {
    const path = this.doc()?.path;
    return this.review().flatMap((c) => (c.path === path ? [c.block] : []));
  });
  /** Uma mensagem pronta (a revisão, o pedido do roadmap) para a conversa da etapa enviar. */
  readonly reviewed = output<string>();

  /** O estado da etapa mostrada e a aprovação dela, que vale só na versão atual (ADR-0011). */
  protected readonly status = computed(() => this.stages().find((s) => s.id === this.shown())?.status);
  protected readonly approval = computed(() => {
    if (this.ws.verification()) return null;
    const status = this.status();
    return status === 'aprovada' || status === 'desatualizada' ? (this.versions()[0]?.approval ?? null) : null;
  });

  /** As etapas logo antes da aberta, para consultar sem sair dela. */
  protected readonly sources = computed(() => {
    const stages = this.stages();
    const index = stages.findIndex((s) => s.id === this.viewed());
    return stages.slice(Math.max(0, index - SOURCES), Math.max(0, index));
  });
  protected readonly viewedLabel = computed(() => this.stages().find((s) => s.id === this.viewed())?.label ?? '');
  protected readonly stageLabel = computed(() => this.stages().find((s) => s.id === this.shown())?.label ?? '');
  /** O Roadmap abre pela visão geral (fases e ADRs); os documentos vêm quando se escolhe um. */
  protected readonly overview = computed(() => this.shown() === 'roadmap' && !this.docs().some((d) => d.path === this.selected()));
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
    return reading?.projectId === this.projectId() && this.shown() === 'reunioes' ? reading : null;
  });
  /**
   * A reunião do documento aberto, cujos tempos levam ao trecho do áudio: as notas
   * (`<reunião>/notas.md`) e a ata dela (`<reunião>.md` na etapa Ata).
   */
  protected readonly notesOf = computed(() => {
    const path = this.doc()?.path;
    if (!path) return null;
    if (this.shown() === 'reunioes') return /^([^/]+)\/notas\.md$/.exec(path)?.[1] ?? null;
    if (this.shown() === 'ata') return /^(\d{4}-\d{2}-\d{2}-\d{4}(?:-\d+)?)\.md$/.exec(path)?.[1] ?? null;
    return null;
  });

  /** O requisito a mostrar quando o documento dos requisitos chegar. */
  private wanted: string | null = null;

  constructor() {
    // Pediram um trecho de reunião (uma nota, a origem de um requisito): o painel vai para a Reunião.
    effect(() => {
      if (this.nav.reading()?.projectId === this.projectId()) untracked(() => this.shown.set('reunioes'));
    });
    // Depois do de cima: ao voltar a um projeto, a leitura antiga não cobre a etapa em que ele abre.
    effect(() => {
      this.projectId();
      const viewed = this.viewed();
      untracked(() => this.shown.set(viewed));
    });
    effect(() => this.approver()?.nativeElement.focus());
    effect(() => {
      this.projectId();
      this.shown();
      untracked(() => {
        this.approving.set(false);
        this.exported.set(null);
        this.comparing.set(null);
        this.docs.set([]);
        this.loaded.set(false);
        this.versions.set([]);
        this.selected.set(null);
      });
    });
    effect(() => {
      this.projectId();
      this.shown();
      this.revision();
      untracked(() => this.reload());
    });
  }

  /** De volta ao documento da etapa aberta, de uma consulta ou das mudanças de uma versão. */
  back(): void {
    this.comparing.set(null);
    this.shown.set(this.viewed());
  }

  /** Um tempo do documento: o da reunião citada antes dele (origem de requisito) ou o da reunião do documento. */
  protected openTime(ref: TimeRef): void {
    const meetingId = ref.meeting ?? this.notesOf();
    if (meetingId) this.nav.open(this.projectId(), meetingId, ref.seconds);
  }

  private readonly pathsByFile = computed(() => documentPathsByFile(this.shown(), this.docs()));

  /** O documento a que um link do documento aberto leva, se for um desta etapa. */
  protected readonly resolve = (href: string): string | null => {
    const from = this.doc()?.path;
    return from ? linkedDocument(this.shown(), from, href, this.pathsByFile()) : null;
  };

  /** Fase e ADR pelo título do documento: o nome do arquivo perde acento, maiúscula e hífen. */
  protected optionLabel(doc: StageDocument): string {
    const title = /^(adr\/\d|fase-)/.test(doc.path) ? /^# (.+)$/m.exec(doc.content)?.[1] : null;
    return title?.replace(/^(\d{4})\. /, 'ADR $1: ') ?? documentLabel(doc.path);
  }

  protected openDocument(path: string): void {
    this.selected.set(path);
    this.host.nativeElement.querySelector('.rolagem')?.scrollTo({ top: 0 });
  }

  /** O mesmo, pelo caminho a partir da raiz do projeto. */
  protected openFile(file: string): void {
    const path = this.pathsByFile().get(file);
    if (path !== undefined) this.openDocument(path);
  }

  protected reload(): void {
    const id = this.projectId();
    const stage = this.shown();
    void this.ws.run(async () => {
      const [docs, versions] = await Promise.all([
        this.api.projects.documents(id, stage),
        this.api.projects.history(id, stage),
      ]);
      if (id !== this.projectId() || stage !== this.shown()) return;
      this.docs.set(docs);
      this.loaded.set(true);
      this.versions.set(versions);
      if (stage === 'requisitos') this.revealWanted();
    });
  }

  /** Da decisão ao requisito que ela atende; a origem dele leva ao trecho da reunião (ADR-0016). */
  protected openRequirement(id: string): void {
    this.wanted = id;
    this.shown.set('requisitos');
  }

  private revealWanted(): void {
    const id = this.wanted;
    this.wanted = null;
    if (!id) return;
    afterNextRender(
      () => {
        const items = this.host.nativeElement.querySelectorAll<HTMLElement>('app-markdown-view :is(li, p)');
        const item = [...items].find((el) => new RegExp(`^\\W*${id}\\b`).test(el.textContent ?? ''));
        item?.scrollIntoView({ block: 'center' });
        item?.animate([{ background: 'var(--mark)' }, { background: 'transparent' }], { duration: 1600, easing: 'ease-out' });
      },
      { injector: this.injector },
    );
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

  protected async compare(version: StageVersion): Promise<void> {
    const id = this.projectId();
    const stage = this.shown();
    await this.ws.run(async () => {
      const files = await this.api.projects.diff(id, stage, version.hash);
      if (id === this.projectId() && stage === this.shown()) this.comparing.set({ version, files });
    });
  }

  protected async restore(version: StageVersion): Promise<void> {
    const id = this.projectId();
    const stage = this.shown();
    this.busy.set(true);
    this.comparing.set(null);
    await this.ws.run(async () => {
      const versions = await this.api.projects.restore(id, stage, version.hash);
      if (id !== this.projectId() || stage !== this.shown()) return;
      const docs = await this.api.projects.documents(id, stage);
      if (id !== this.projectId() || stage !== this.shown()) return;
      this.versions.set(versions);
      this.docs.set(docs);
    });
    await this.ws.refresh(id);
    this.busy.set(false);
  }

  /** Um item saiu da mudança: há uma versão nova do documento, e o estado da etapa pode ter mudado. */
  protected changeWithdrawn(): void {
    this.reload();
    void this.ws.refresh(this.projectId());
  }

  protected async exportPdf(path: string): Promise<void> {
    const id = this.projectId();
    const stage = this.shown();
    this.busy.set(true);
    this.exported.set(null);
    await this.ws.run(async () => {
      const file = await this.api.artifacts.exportPdf(id, stage, path);
      if (id === this.projectId() && stage === this.shown()) this.exported.set(file);
    });
    this.busy.set(false);
  }

  protected async approve(by: string): Promise<void> {
    if (!by.trim()) return;
    const id = this.projectId();
    const stage = this.shown();
    this.busy.set(true);
    if (await this.ws.approve(id, stage, by)) {
      this.approving.set(false);
      this.reload();
    }
    this.busy.set(false);
  }
}
