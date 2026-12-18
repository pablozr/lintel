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
import { Workspace } from '../core/workspace';
import { MeetingNav } from '../meetings/meeting-nav';
import { MeetingsPanel } from '../meetings/meetings-panel';
import { TranscriptView } from '../meetings/transcript-view';
import { MarkdownView, type TimeRef } from './markdown-view';
import { VersionDiff } from './version-diff';

/** Abas do painel: a etapa vista e até duas antes dela. */
const TABS = 3;

/** O documento da etapa, à esquerda da conversa: os `.md` dela, as reuniões na Reunião e as versões. */
@Component({
  selector: 'app-artifact-panel',
  imports: [MeetingsPanel, MarkdownView, TranscriptView, VersionDiff],
  template: `
    <div class="rolagem">
      <div class="folha">
      @if (tabs().length > 1) {
        <nav class="abas" aria-label="Documentos das etapas">
          @for (tab of tabs(); track tab.id) {
            <button [class.ativa]="tab.id === shown()" [attr.aria-pressed]="tab.id === shown()" (click)="shown.set(tab.id)">
              {{ tab.label }}
            </button>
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

      @if (doc(); as d) {
        <article class="doc" data-testid="artifact-doc">
          <p class="label">{{ stageLabel() }} · V{{ versions().length }}</p>
          <h2 class="doc-title">{{ d.title }}</h2>
          <p class="meta" [title]="d.path">
            @if (versions()[0]; as last) {
              Atualizado {{ formatDate(last.date) }}
            } @else {
              {{ d.label }}
            }
          </p>
          <div class="aprovacao" data-testid="approval">
            @if (approving()) {
              <input
                class="input"
                data-testid="approver-input"
                placeholder="Quem aprovou? Enter confirma"
                aria-label="Quem aprovou"
                [disabled]="busy()"
                (keydown.enter)="approve($any($event.target).value)"
                (keydown.escape)="approving.set(false)"
                #approver
              />
              <button class="btn btn-ghost" (click)="approving.set(false)">Cancelar</button>
            } @else if (approval(); as a) {
              @if (status() === 'desatualizada') {
                <span class="caption aviso">
                  Uma etapa anterior mudou depois da aprovação v{{ a.version }}. Atualize o documento e aprove de novo.
                </span>
              } @else {
                <span class="caption">Aprovada por {{ a.by }}, {{ formatDate(a.date) }} · v{{ a.version }}</span>
              }
            } @else {
              <button class="btn btn-ghost" data-testid="approve" [disabled]="busy()" (click)="approving.set(true)">
                Marcar como aprovado
              </button>
            }
            @if (!approving()) {
              <button class="btn btn-ghost pdf" data-testid="export-pdf" [disabled]="busy()" (click)="exportPdf(d.path)">
                Exportar PDF
              </button>
              @if (exported(); as file) {
                <span class="caption" data-testid="pdf-saved" [title]="file">PDF salvo</span>
              }
            }
          </div>
          @if (docs().length > 1) {
            <select class="input arquivo" aria-label="Arquivo" [value]="d.path" (change)="selected.set($any($event.target).value)">
              @for (option of docs(); track option.path) {
                <option [value]="option.path" [selected]="option.path === d.path">{{ documentLabel(option.path) }}</option>
              }
            </select>
          }
          <app-markdown-view
            [blocks]="d.blocks"
            [times]="!!notesOf() || shown() === 'requisitos'"
            [comments]="reviewable()"
            [marked]="marked()"
            (time)="openTime($event)"
            (comment)="addComment($event)"
          />
        </article>
      } @else if (shown() !== 'reunioes') {
        <div class="vazio">
          <svg class="icon" viewBox="0 0 24 24"><path [attr.d]="icons.file" /></svg>
          <p class="caption">Nenhum documento em {{ stageLabel() }} ainda. Peça na conversa ao lado.</p>
        </div>
      }
      }
      </div>
    </div>

    @if (review().length) {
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
        @for (version of versions(); track version.hash; let first = $first) {
          <div class="versao" data-testid="stage-version">
            <span class="mono hash">{{ version.hash.slice(0, 7) }}</span>
            <span class="msg" [title]="version.message">{{ humanize(version.message) }}</span>
            @if (version.approval; as a) {
              <span class="caption" [title]="'Aprovada por ' + a.by + ', ' + formatDate(a.date)">aprovada v{{ a.version }}</span>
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
              <button class="btn btn-ghost" [disabled]="busy()" [title]="formatDate(version.date)" (click)="restore(version)">
                Voltar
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
    }
    .abas {
      display: flex;
      gap: 2px;
      min-width: 0;
      margin-left: -10px;
    }
    .abas button {
      height: 26px;
      padding: 0 10px;
      border: 0;
      border-radius: var(--radius-md);
      background: transparent;
      color: var(--text-subtle);
      font: var(--font-caption);
      white-space: nowrap;
      cursor: pointer;
    }
    .abas button:hover {
      color: var(--text);
    }
    .abas button.ativa {
      color: var(--text);
      background: var(--hover);
    }
    .rolagem {
      flex: 1;
      overflow-y: auto;
    }
    /* Largura de leitura: o documento não estica com a coluna. */
    .folha {
      max-width: 720px;
      margin: 0 auto;
      padding: 28px 40px 40px;
      display: flex;
      flex-direction: column;
      gap: var(--space-6);
    }
    .doc-title {
      margin: 6px 0 2px;
      font: 600 20px/26px var(--font-sans);
      letter-spacing: -0.02em;
    }
    .meta {
      margin: 0 0 14px;
      font: 400 12px/16px var(--font-sans);
      color: var(--text-subtle);
      overflow-wrap: anywhere;
    }
    .arquivo {
      margin-bottom: var(--space-3);
    }
    .aprovacao {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      min-height: 32px;
      margin: -6px 0 14px;
    }
    .aprovacao .btn {
      margin-left: -10px;
    }
    .aprovacao .pdf {
      margin-left: auto;
    }
    .aprovacao .input {
      max-width: 280px;
    }
    .aprovacao .aviso {
      color: var(--warning);
    }
    .vazio {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: var(--space-2);
      margin-top: var(--space-8);
      text-align: center;
      color: var(--text-subtle);
    }
    .vazio .caption {
      margin: 0;
      max-width: 240px;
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
      padding-left: var(--space-2);
      border-left: 2px solid var(--accent);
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
    .icone {
      width: 28px;
      justify-content: center;
      padding: 0;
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
    .hash {
      font-size: 11px;
      color: var(--text-subtle);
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
  private readonly ws = inject(Workspace);
  private readonly nav = inject(MeetingNav);
  protected readonly icons = icons;
  protected readonly formatDate = formatDate;
  protected readonly documentLabel = documentLabel;
  protected readonly humanize = humanizeMeetingIds;

  readonly projectId = input.required<string>();
  readonly stages = input.required<StageSummary[]>();
  /** Etapa aberta na conversa; o painel começa nela. */
  readonly viewed = input.required<StageId>();
  /** Sobe quando a etapa pode ter mudado no disco (uma execução terminou). */
  readonly revision = input(0);

  protected readonly shown = signal<StageId>('reunioes');
  protected readonly docs = signal<StageDocument[]>([]);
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
  /** A revisão pronta, para a conversa da etapa enviar. */
  readonly reviewed = output<string>();

  /** O estado da etapa mostrada e a aprovação dela, que vale só na versão atual (ADR-0011). */
  protected readonly status = computed(() => this.stages().find((s) => s.id === this.shown())?.status);
  protected readonly approval = computed(() => {
    const status = this.status();
    return status === 'aprovada' || status === 'desatualizada' ? (this.versions()[0]?.approval ?? null) : null;
  });

  protected readonly tabs = computed(() => {
    const stages = this.stages();
    const index = stages.findIndex((s) => s.id === this.viewed());
    return stages.slice(Math.max(0, index - TABS + 1), index + 1);
  });
  protected readonly stageLabel = computed(() => this.stages().find((s) => s.id === this.shown())?.label ?? '');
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

  constructor() {
    // Pediram um trecho de reunião (uma nota, a origem de um requisito): o painel vai para a Reunião.
    effect(() => {
      if (this.nav.reading()?.projectId === this.projectId()) untracked(() => this.shown.set('reunioes'));
    });
    effect(() => {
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

  /** Um tempo do documento: o da reunião citada antes dele (origem de requisito) ou o da reunião do documento. */
  protected openTime(ref: TimeRef): void {
    const meetingId = ref.meeting ?? this.notesOf();
    if (meetingId) this.nav.open(this.projectId(), meetingId, ref.seconds);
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
    if (!this.reviewReady()) return;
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
      this.versions.set(await this.api.projects.restore(id, stage, version.hash));
      this.docs.set(await this.api.projects.documents(id, stage));
    });
    await this.ws.refresh(id);
    this.busy.set(false);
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
