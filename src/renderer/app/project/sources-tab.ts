import { afterNextRender, Component, computed, effect, ElementRef, inject, Injector, input, linkedSignal, signal, untracked } from '@angular/core';
import type { MeetingSummary, StageDocument, StageId, StageSummary, StageVersion } from '../../../shared/contracts';
import { documentTitle, parseMarkdown } from '../../../shared/markdown';
import { documentPathsByFile, linkedDocument } from '../../../shared/stage-paths';
import { LINTEL_API } from '../core/api';
import { documentLabel, errorMessage, formatDate, humanizeMeetingIds } from '../core/format';
import { Workspace } from '../core/workspace';
import { MeetingNav } from '../meetings/meeting-nav';
import { clock } from '../meetings/recorder';
import { TranscriptView } from '../meetings/transcript-view';
import { MarkdownView, type TimeRef } from './markdown-view';

/** Quantas etapas anteriores ficam à mão, além da Reunião. */
const SOURCES = 2;
const MODE_LABEL = { online: 'Online', presencial: 'Presencial', hibrida: 'Híbrida' } as const;

interface Content {
  key: string;
  docs: StageDocument[];
  versions: StageVersion[];
  meetings: MeetingSummary[];
}

/** De onde o documento da etapa veio, na aba Fontes: só leitura, e o documento continua na tela. */
@Component({
  selector: 'app-sources-tab',
  imports: [MarkdownView, TranscriptView],
  template: `
    @if (sources().length) {
      <div class="seg" role="group" aria-label="Fontes">
        @for (s of sources(); track s.id) {
          <button [attr.aria-pressed]="s.id === source()" (click)="choose(s.id)">{{ s.label }}</button>
        }
      </div>
      @if (!reading() && failure(); as text) {
        <div class="falha" role="alert">
          <p>Não deu para ler esta fonte. {{ text }}</p>
          <button class="btn" data-testid="source-retry" (click)="retry()">Tentar de novo</button>
        </div>
      }
      @if (reading()) {
        <app-transcript-view [active]="active()" [readOnly]="true" (retried)="focusSource()" />
      } @else if (content(); as c) {
        @if (source() === 'reunioes') {
          @for (m of c.meetings; track m.id) {
            <button class="reuniao" data-testid="source-meeting" (click)="nav.open(projectId(), m.id)">
              <span>Reunião de {{ formatDate(m.startedAt) }}</span>
              <span class="caption"><span class="mono">{{ clock(m.durationSec) }}</span> · {{ modeLabel[m.mode] }}</span>
            </button>
          } @empty {
            <p class="vazio">Nenhuma reunião gravada.</p>
          }
        } @else if (doc(); as d) {
          <h2 class="fonte-titulo" [title]="d.path">{{ d.title }}</h2>
          @if (caption(); as text) {
            <p class="quando">{{ text }}</p>
          }
          @if (c.docs.length > 1) {
            <select class="input arquivo" aria-label="Arquivo da fonte" (change)="selected.set($any($event.target).value)">
              @for (option of c.docs; track option.path) {
                <option [value]="option.path" [selected]="option.path === d.path">{{ label(option.path) }}</option>
              }
            </select>
          }
          <app-markdown-view [blocks]="d.blocks" [times]="times()" [resolve]="resolve" (document)="selected.set($event)" (time)="openTime($event)" />
        } @else {
          <p class="vazio">Esta etapa ainda não tem documento. Quando ele for gerado, aparece aqui.</p>
        }
      } @else if (!failure()) {
        <p class="lendo" role="status">Lendo a fonte…</p>
      }
    } @else {
      <p class="vazio">A Reunião é a primeira etapa: não há fonte anterior.</p>
    }
  `,
  styles: `
    :host {
      display: block;
      flex: 1;
      min-height: 0;
      overflow-y: auto;
      padding: 22px 20px;
    }
    /* Cada opção tem a largura do próprio nome: no painel estreito a linha quebra, e o nome não é cortado. */
    .seg {
      display: flex;
      flex-wrap: wrap;
      gap: 2px;
      margin-bottom: var(--space-4);
      padding: 2px;
      border-radius: var(--radius-lg);
      background: var(--selected);
    }
    .seg button {
      flex: 1 0 auto;
      height: 28px;
      padding: 0 var(--space-2);
      border: 0;
      border-radius: var(--radius-md);
      background: transparent;
      color: var(--text-muted);
      font: var(--font-ui);
      white-space: nowrap;
      cursor: pointer;
    }
    .seg button[aria-pressed='true'] {
      background: var(--raised);
      box-shadow: var(--shadow-low);
      color: var(--text);
    }
    .fonte-titulo {
      margin: 0;
      font: 600 18px/25px var(--font-sans);
      letter-spacing: -0.01em;
    }
    .quando {
      margin: var(--space-1) 0 var(--space-4);
      color: var(--text-subtle);
      font: var(--font-caption);
    }
    .arquivo {
      margin-bottom: var(--space-4);
    }
    app-markdown-view {
      display: block;
      margin-top: var(--space-4);
    }
    .reuniao {
      display: flex;
      flex-direction: column;
      gap: 2px;
      width: 100%;
      padding: 9px 10px;
      border: 0;
      border-radius: var(--radius-lg);
      background: transparent;
      color: var(--text);
      font: var(--font-ui);
      text-align: left;
      cursor: pointer;
    }
    .reuniao:hover {
      background: var(--hover);
      --text-subtle: var(--text-muted);
    }
    .falha {
      margin-bottom: var(--space-4);
      color: var(--danger);
      overflow-wrap: anywhere;
    }
    /* Só aparece se a leitura passar de um instante: numa rápida, piscaria. */
    .lendo {
      color: var(--text-muted);
      animation: aparece var(--motion-base) 400ms backwards;
    }
    @keyframes aparece {
      from {
        opacity: 0;
      }
    }
    .vazio {
      margin: var(--space-6) 0;
      color: var(--text-muted);
      text-align: center;
    }
  `,
})
export class SourcesTab {
  private readonly api = inject(LINTEL_API);
  private readonly ws = inject(Workspace);
  protected readonly nav = inject(MeetingNav);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  protected readonly formatDate = formatDate;
  protected readonly clock = clock;
  protected readonly label = documentLabel;
  protected readonly modeLabel = MODE_LABEL;

  readonly projectId = input.required<string>();
  readonly stages = input.required<StageSummary[]>();
  /** A etapa aberta: as fontes são as anteriores a ela. */
  readonly viewed = input.required<StageId>();
  readonly revision = input(0);
  /** A aba está na frente: só então lê, e o áudio só toca assim. */
  readonly active = input(false);

  protected readonly sources = computed(() => {
    const stages = this.stages();
    const index = stages.findIndex((s) => s.id === this.viewed());
    if (index <= 0) return [];
    const near = stages.slice(Math.max(0, index - SOURCES), index);
    return index > SOURCES ? [stages[0]!, ...near] : near;
  });
  /** O trecho pedido neste projeto. Na etapa Reunião ele é o próprio documento, não uma fonte. */
  protected readonly reading = computed(() => {
    const reading = this.nav.reading();
    // Lido sempre, também na Reunião: é o que anota o trecho que já estava aberto.
    const stale = this.stale();
    return reading?.projectId === this.projectId() && this.viewed() !== 'reunioes' && reading.seq !== stale ? reading : null;
  });
  /** O trecho que já estava aberto ao chegar nesta etapa: não toma a fonte nem toca sozinho. */
  private readonly opened = this.nav.reading()?.seq;
  private readonly stale = linkedSignal<{ key: string; seq: number | undefined }, number | undefined>({
    source: () => ({ key: `${this.projectId()}/${this.viewed()}`, seq: this.nav.reading()?.seq }),
    computation: (now, before) => (!before ? this.opened : before.source.key !== now.key ? now.seq : before.value),
  });
  /** A escolhida; um trecho pedido leva à Reunião, e fechá-lo deixa nela. */
  private readonly chosen = linkedSignal<{ key: string; reading: boolean }, StageId | null>({
    source: () => ({ key: `${this.projectId()}/${this.viewed()}`, reading: !!this.reading() }),
    computation: (now, before) => (now.reading ? 'reunioes' : before?.source.key === now.key ? before.value : null),
  });
  protected readonly source = computed(() => {
    const sources = this.sources();
    return (sources.find((s) => s.id === this.chosen()) ?? sources.at(-1))?.id ?? null;
  });

  private readonly key = computed(() => `${this.projectId()}/${this.viewed()}/${this.source()}`);
  private readonly loaded = signal<Content | null>(null);
  /** Só o que foi lido para a fonte na tela: a resposta que chega tarde não aparece. */
  protected readonly content = computed(() => {
    const content = this.loaded();
    return content?.key === this.key() ? content : null;
  });
  protected readonly selected = linkedSignal({ source: this.key, computation: (): string | null => null });
  protected readonly doc = computed(() => {
    const docs = this.content()?.docs ?? [];
    const doc = docs.find((d) => d.path === this.selected()) ?? docs[0];
    if (!doc) return null;
    const blocks = parseMarkdown(doc.content);
    const title = documentTitle(blocks);
    return { path: doc.path, title: title ? humanizeMeetingIds(title) : documentLabel(doc.path), blocks: title ? blocks.slice(1) : blocks };
  });
  /** A situação da aprovação, que vale só na versão atual (ADR-0011). */
  protected readonly caption = computed(() => {
    if (this.ws.verification()) return null;
    const status = this.stages().find((s) => s.id === this.source())?.status;
    const approval = this.content()?.versions[0]?.approval;
    if (approval && status === 'aprovada') return `Aprovada por ${approval.by}, ${formatDate(approval.date)}`;
    return status === 'desatualizada' ? 'Desatualizada: uma etapa anterior mudou depois da aprovação' : 'Ainda sem aprovação';
  });
  /** A ata é de uma reunião, e os tempos dela levam ao áudio. */
  private readonly meetingOfDoc = computed(() => {
    const path = this.doc()?.path;
    return path && this.source() === 'ata' ? (/^(\d{4}-\d{2}-\d{2}-\d{4}(?:-\d+)?)\.md$/.exec(path)?.[1] ?? null) : null;
  });
  protected readonly times = computed(() => !!this.meetingOfDoc() || this.source() === 'requisitos' || this.source() === 'roadmap');

  /** A falha fica na própria aba: o aviso do app é apagado pela próxima ação. */
  private readonly failed = signal<{ key: string; message: string } | null>(null);
  protected readonly failure = computed(() => {
    const failed = this.failed();
    return failed?.key === this.key() ? failed.message : null;
  });
  /** Só a última leitura pedida vale, mesmo entre duas da mesma fonte. */
  private reads = 0;

  /** O requisito a mostrar quando o documento dos requisitos chegar. */
  private wanted: string | null = null;

  constructor() {
    effect(() => {
      this.revision();
      if (this.active() && this.source() && !this.reading()) {
        this.key();
        untracked(() => void this.load());
      }
    });
    // Fechada a transcrição, o botão "Voltar" some: o foco fica na fonte escolhida.
    let wasReading = false;
    effect(() => {
      const reading = !!this.reading();
      const closed = wasReading && !reading;
      wasReading = reading;
      if (closed && this.host.nativeElement.contains(globalThis.document?.activeElement))
        this.whenDrawn(() => this.focusSource());
    });
  }

  protected choose(source: StageId): void {
    if (this.reading()) this.nav.close();
    this.chosen.set(source);
  }

  /** Da decisão de arquitetura ao requisito que ela atende; a origem dele leva ao trecho (ADR-0016). */
  showRequirement(id: string): void {
    this.wanted = id;
    this.choose('requisitos');
    if (this.content()) this.revealWanted();
  }

  /** O mesmo critério da barra de tempos do documento principal. */
  protected openTime(ref: TimeRef): void {
    const meetingId = ref.meeting ?? this.meetingOfDoc();
    if (meetingId) this.nav.open(this.projectId(), meetingId, ref.seconds);
  }

  protected readonly resolve = (href: string): string | null => {
    const from = this.doc()?.path;
    const source = this.source();
    return from && source ? linkedDocument(source, from, href, documentPathsByFile(source, this.content()?.docs ?? [])) : null;
  };

  private async load(): Promise<void> {
    const key = this.key();
    const id = this.projectId();
    const source = this.source()!;
    const read = ++this.reads;
    this.failed.set(null);
    try {
      const [docs, versions, meetings] =
        source === 'reunioes'
          ? [[], [], await this.api.meetings.list(id)]
          : [...(await Promise.all([this.api.projects.documents(id, source), this.api.projects.history(id, source)])), []];
      if (read !== this.reads) return;
      this.loaded.set({ key, docs, versions, meetings });
      this.revealWanted();
    } catch (error) {
      if (read === this.reads) this.failed.set({ key, message: errorMessage(error) });
    }
  }

  protected retry(): void {
    // O botão some ao ser clicado: sem isto o foco sai do painel e o Esc não o fecha.
    this.focusSource();
    void this.load();
  }

  protected focusSource(): void {
    this.host.nativeElement.querySelector<HTMLElement>('.seg [aria-pressed="true"]')?.focus();
  }

  private revealWanted(): void {
    const id = this.wanted;
    if (!id || this.source() !== 'requisitos') return;
    this.wanted = null;
    this.whenDrawn(() => {
      const items = this.host.nativeElement.querySelectorAll<HTMLElement>('app-markdown-view :is(li, p)');
      const item = [...items].find((el) => new RegExp(`^\\W*${id}\\b`).test(el.textContent ?? ''));
      item?.scrollIntoView({ block: 'center' });
      item?.animate([{ background: 'var(--mark)' }, { background: 'transparent' }], { duration: 1600, easing: 'ease-out' });
    });
  }

  private whenDrawn(run: () => void): void {
    afterNextRender(run, { injector: this.injector });
  }
}
