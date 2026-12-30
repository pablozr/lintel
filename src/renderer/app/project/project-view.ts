import { NgTemplateOutlet } from '@angular/common';
import {
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  linkedSignal,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import type { StageId, StageSummary } from '../../../shared/contracts';
import { Confirm } from '../core/confirm';
import { LINTEL_API } from '../core/api';
import { needsYou, statusLabel } from '../core/format';
import { icons } from '../core/icons';
import { Workspace } from '../core/workspace';
import { MeetingNav } from '../meetings/meeting-nav';
import { clock, Recorder } from '../meetings/recorder';
import { ArtifactPanel } from './artifact-panel';
import { BackupDialog } from './backup-dialog';
import { RedactionDialog } from './redaction-dialog';
import { CodeDialog } from './code-dialog';
import { PdfTemplateDialog } from './pdf-template-dialog';
import { VocabularyDialog } from './vocabulary-dialog';
import { StageChat } from './stage-chat';

const SHARE_KEY = 'lintel.conversa';
/** O lado escondido, lembrado entre sessões. */
const FOCUS_KEY = 'lintel.foco';
/** A conversa ocupa 44% da área por padrão, nunca menos de 400px; o documento fica com o resto. */
const DEFAULT_SHARE = 0.44;
const CONVERSATION_MIN = 400;
const DOCUMENT_MIN = 360;
/** Arrastar o divisor até deixar um lado com menos que isto recolhe esse lado. */
const COLLAPSE_AT = 200;
/** Passo das setas no divisor focado. */
const KEY_STEP = 32;

/** Os dois lados, ou um deles sozinho (o outro vira uma alça fina na borda). */
type Focus = 'ambos' | 'documento' | 'conversa';

/**
 * Projeto aberto: o documento da etapa à esquerda e a conversa à direita, com um divisor entre os
 * dois. Uma etapa sem documento é só conversa; ela se divide quando o primeiro documento chega.
 */
@Component({
  selector: 'app-project-view',
  imports: [StageChat, ArtifactPanel, BackupDialog, CodeDialog, RedactionDialog, VocabularyDialog, PdfTemplateDialog, NgTemplateOutlet],
  host: {
    '(document:pointerdown)': 'closeMenu($event)',
    '(document:keydown)': 'shortcut($event)',
    '[class.arrastando]': 'dragging()',
  },
  template: `
    @if (project(); as p) {
      <ng-template #identidade>
        @if (renaming()) {
          <input
            class="input titulo-input"
            data-testid="rename-input"
            [value]="p.name"
            (keydown.enter)="saveName($any($event.target).value)"
            (keydown.escape)="renaming.set(false)"
            (blur)="renaming.set(false)"
            #nameInput
          />
        } @else {
          <h1 class="titulo" [title]="p.dir" (dblclick)="startRename()">{{ p.name }}</h1>
        }
        <nav class="trilho" aria-label="Etapas">
          @for (stage of p.stages; track stage.id; let first = $first; let i = $index) {
            @if (!first) {
              <span class="liga" [class.feita]="p.stages[i - 1]?.status === 'aprovada'"></span>
            }
            <button
              class="passo"
              [attr.aria-label]="stage.label"
              [attr.aria-current]="stage.id === viewed()?.id ? 'step' : null"
              [title]="stage.label + ': ' + statusLabel[stage.status]"
              (click)="openStage(p.id, stage.id)"
            >
              <span class="n" [class]="railClass(stage)"></span>
              <span class="rotulo">{{ stage.label }}</span>
            </button>
          }
        </nav>
      </ng-template>

      <ng-template #acoes>
        <span class="espaco"></span>
        @if (recording()) {
          <button class="ao-vivo" data-testid="rec-titlebar" title="Voltar para a gravação" (click)="openRecording()">
            <span class="onda" aria-hidden="true">
              @for (bar of rec.wave(); track $index) {
                <i [style.height.%]="25 + bar * 0.75"></i>
              }
            </span>
            {{ clock(rec.elapsed()) }}
          </button>
        }
        @if (p.archived) {
          <span class="caption">Arquivado</span>
        } @else {
          <div class="menu-host">
            <button
              class="btn btn-ghost icone"
              title="Mais ações"
              aria-label="Mais ações"
              [attr.aria-expanded]="menuOpen()"
              (click)="menuOpen.set(!menuOpen())"
            >
              <svg viewBox="0 0 24 24"><path [attr.d]="icons.more" /></svg>
            </button>
            @if (menuOpen()) {
              <div class="menu" role="menu">
                <button role="menuitem" (click)="startRename()">Renomear</button>
                <button role="menuitem" data-testid="open-backup" (click)="openBackup()">Fazer cópia…</button>
                <button role="menuitem" data-testid="open-redaction" (click)="openRedaction()">Ocultar dados pessoais…</button>
                <button role="menuitem" data-testid="open-vocabulary" (click)="openVocabulary()">Vocabulário da transcrição…</button>
                <button role="menuitem" data-testid="open-template" (click)="openTemplate()">Modelo do PDF…</button>
                <button role="menuitem" data-testid="open-code" (click)="openCode()">Ligar a código existente…</button>
                <button role="menuitem" data-testid="archive-project" (click)="archive()">Arquivar</button>
              </div>
            }
          </div>
        }
        <button
          class="btn btn-ghost icone painel-btn"
          data-testid="toggle-document"
          [title]="documentTitle()"
          [attr.aria-label]="documentTitle()"
          [attr.aria-pressed]="documentShown()"
          [disabled]="!split()"
          (click)="toggleDocument()"
        >
          <svg viewBox="0 0 24 24">
            @if (documentShown()) {
              <path class="faixa" [attr.d]="icons.panelMain" />
            }
            <path [attr.d]="icons.panel" />
          </svg>
        </button>
        <button
          class="btn btn-ghost icone painel-btn"
          data-testid="toggle-conversation"
          [title]="toggleTitle()"
          [attr.aria-label]="toggleTitle()"
          [attr.aria-pressed]="conversationShown()"
          [disabled]="!split()"
          (click)="toggleConversation()"
        >
          <svg viewBox="0 0 24 24">
            @if (conversationShown()) {
              <path class="faixa" [attr.d]="icons.panelPane" />
            }
            <path [attr.d]="icons.panel" />
          </svg>
        </button>
      </ng-template>

      @if (split()) {
        <section class="documento" data-testid="document-column" [class.fora]="focus() === 'conversa'">
          <header class="barra-app barra arrastar" [class.ultima]="focus() === 'documento'" [class.antes-alca]="focus() === 'documento'">
            <ng-container [ngTemplateOutlet]="identidade" />
            @if (focus() === 'documento') {
              <ng-container [ngTemplateOutlet]="acoes" />
            }
          </header>
          @if (viewed(); as s) {
            <app-artifact-panel
              class="encaixe"
              [projectId]="p.id"
              [stages]="p.stages"
              [viewed]="s.id"
              [revision]="revision()"
              (reviewed)="sendReview($event)"
            />
          }
        </section>
        <div
          class="divisor"
          data-testid="divider"
          role="separator"
          tabindex="0"
          aria-orientation="vertical"
          aria-label="Divisor entre o documento e a conversa"
          [attr.aria-valuenow]="focus() === 'ambos' ? conversationWidth() : null"
          [class.recolhido]="focus() !== 'ambos'"
          [title]="dividerTitle()"
          (pointerdown)="startDrag($event)"
          (dblclick)="resetWidth()"
          (keydown)="nudge($event)"
        ></div>
      }

      <section
        class="conversa"
        data-testid="conversation-column"
        [class.fora]="split() && focus() === 'documento'"
        [class.lado]="split() && focus() === 'ambos'"
        [style.width.px]="split() && focus() === 'ambos' ? conversationWidth() : null"
      >
        <header class="barra-app barra arrastar ultima" [class.apos-alca]="split() && focus() === 'conversa'">
          @if (!split() || focus() === 'conversa') {
            <ng-container [ngTemplateOutlet]="identidade" />
          }
          <ng-container [ngTemplateOutlet]="acoes" />
        </header>
        @if (viewed(); as s) {
          <app-stage-chat [class.encaixe]="!split()" [projectId]="p.id" [stage]="s.id" [stageLabel]="s.label" [hasDocument]="hasDocument()" [approved]="!ws.verification() && s.status === 'aprovada'" [codeLinked]="codeLinked()" (finished)="changed(p.id)" />
        }
      </section>
      @if (linkingCode()) {
        <app-code-dialog [project]="p" (closed)="codeClosed(p.id)" />
      }
      @if (backingUp()) {
        <app-backup-dialog [project]="p" (closed)="backingUp.set(false)" />
      }
      @if (redacting()) {
        <app-redaction-dialog [project]="p" (closed)="redacting.set(false)" />
      }
      @if (editingVocabulary()) {
        <app-vocabulary-dialog [project]="p" (closed)="editingVocabulary.set(false)" />
      }
      @if (editingTemplate()) {
        <app-pdf-template-dialog [project]="p" (closed)="editingTemplate.set(false)" />
      }
    }
  `,
  styles: `
    :host {
      display: flex;
      flex: 1;
      min-width: 0;
      min-height: 0;
    }
    :host(.arrastando) {
      cursor: col-resize;
      user-select: none;
    }
    .documento,
    .conversa {
      display: flex;
      flex-direction: column;
      flex: 1;
      min-width: 0;
    }
    .conversa.lado {
      flex: none;
    }
    .fora {
      display: none;
    }
    app-artifact-panel,
    app-stage-chat {
      flex: 1;
      min-height: 0;
    }
    app-stage-chat {
      border-top: 1px solid var(--hair);
      background: var(--canvas);
    }
    /* A largura da própria barra decide se o trilho mostra os nomes; o z-index mantém o menu por cima da coluna. */
    .barra {
      position: relative;
      z-index: 3;
      container-type: inline-size;
      gap: var(--space-1);
      padding: 0 var(--space-3) 0 20px;
    }
    /* A barra da última coluna visível fica embaixo dos controles do Windows. */
    .barra.ultima {
      padding-right: calc(var(--controles) + var(--space-2));
    }
    /* A alça do lado recolhido ocupa 8px: a barra desconta, e o título e os ícones não andam ao recolher. */
    .barra.apos-alca {
      padding-left: 12px;
    }
    .barra.antes-alca {
      padding-right: var(--controles);
    }
    /* Um filete de 1px abaixo da barra, com 9px de pega; recolhido, vira uma alça fina na borda que traz o lado de volta. */
    .divisor {
      position: relative;
      z-index: 2;
      flex: none;
      width: 1px;
      margin-top: 44px;
      background: var(--hair);
      outline-offset: -1px;
    }
    .divisor::before {
      content: '';
      position: absolute;
      top: 0;
      bottom: 0;
      left: -4px;
      right: -4px;
      cursor: col-resize;
    }
    .divisor:hover,
    :host(.arrastando) .divisor {
      background: var(--border-strong);
    }
    .divisor.recolhido {
      width: 8px;
      background: var(--canvas);
      box-shadow: inset 1px 0 0 var(--hair), inset -1px 0 0 var(--hair);
    }
    .divisor.recolhido::before {
      left: 0;
      right: 0;
      cursor: pointer;
    }
    .divisor.recolhido::after {
      content: '';
      position: absolute;
      top: 50%;
      left: 2px;
      width: 4px;
      height: 32px;
      margin-top: -16px;
      border-radius: 2px;
      background: var(--border-strong);
      opacity: 0.6;
    }
    .divisor.recolhido:hover {
      background: var(--hover);
    }
    .painel-btn[aria-pressed='true'] {
      color: var(--text);
    }
    .painel-btn .faixa {
      fill: currentColor;
      stroke: none;
    }
    .titulo {
      margin: 0 var(--space-3) 0 0;
      font: 600 13px/18px var(--font-sans);
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .titulo-input {
      width: 240px;
      height: 28px;
    }
    .trilho {
      display: flex;
      align-items: center;
      flex: none;
    }
    .passo {
      display: flex;
      align-items: center;
      gap: 6px;
      height: 26px;
      padding: 0 var(--space-2);
      border: 0;
      border-radius: var(--radius-md);
      background: transparent;
      color: var(--text-subtle);
      font: var(--font-caption);
      cursor: pointer;
      transition: background var(--motion-fast) var(--motion-easing);
    }
    .passo:hover {
      --text-subtle: var(--text-muted);
      background: var(--hover);
      color: var(--text);
    }
    .passo[aria-current] {
      background: var(--selected);
      color: var(--text);
    }
    .n {
      flex: none;
      width: 7px;
      height: 7px;
      border-radius: 50%;
      box-shadow: inset 0 0 0 1.5px var(--border-strong);
    }
    .n.vista {
      background: var(--accent);
      box-shadow: none;
    }
    .n.esperando {
      background: var(--warning);
      box-shadow: none;
    }
    /* Aprovada: um visto no lugar do ponto. */
    .n.feito {
      width: 8px;
      height: 4px;
      margin: 0 0 3px;
      border: solid var(--text-muted);
      border-width: 0 0 1.5px 1.5px;
      border-radius: 0;
      box-shadow: none;
      transform: rotate(-45deg);
    }
    .liga {
      width: 6px;
      height: 1px;
      background: var(--border-strong);
      opacity: 0.45;
    }
    .liga.feita {
      opacity: 1;
    }
    /* Sem largura para os cinco nomes, fica só o da etapa na tela. */
    @container (max-width: 600px) {
      .passo:not([aria-current]) .rotulo {
        display: none;
      }
    }
    .ao-vivo {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      height: 28px;
      padding: 0 var(--space-2);
      border: 0;
      border-radius: var(--radius-md);
      background: transparent;
      color: var(--danger);
      font: 500 12px/16px var(--font-mono);
      font-variant-numeric: tabular-nums;
      cursor: pointer;
    }
    .ao-vivo:hover {
      background: var(--hover);
    }
    .onda {
      display: flex;
      align-items: center;
      gap: 2px;
      height: 14px;
    }
    .onda i {
      width: 2px;
      border-radius: 1px;
      background: var(--danger);
      transition: height var(--motion-fast) linear;
    }
    .menu-host {
      position: relative;
    }
    .menu {
      right: 0;
      top: 32px;
    }
  `,
})
export class ProjectView {
  protected readonly ws = inject(Workspace);
  private readonly confirm = inject(Confirm);
  protected readonly rec = inject(Recorder);
  private readonly api = inject(LINTEL_API);
  private readonly nav = inject(MeetingNav);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly icons = icons;
  protected readonly statusLabel = statusLabel;
  protected readonly clock = clock;

  protected readonly renaming = signal(false);
  protected readonly menuOpen = signal(false);
  protected readonly backingUp = signal(false);
  protected readonly redacting = signal(false);
  protected readonly linkingCode = signal(false);
  /** Se este projeto tem repositório ligado nesta máquina. */
  protected readonly codeLinked = signal(false);
  protected readonly editingVocabulary = signal(false);
  protected readonly editingTemplate = signal(false);
  /** Sobe quando uma execução termina, para o painel reler a etapa. */
  protected readonly revision = signal(0);
  private readonly nameInput = viewChild<ElementRef<HTMLInputElement>>('nameInput');
  private readonly chat = viewChild(StageChat);
  private readonly panel = viewChild(ArtifactPanel);

  protected readonly focus = signal<Focus>(readFocus());
  /** Fração da área que a conversa ocupa, lembrada entre sessões. */
  private readonly share = signal(readShare());
  private readonly areaWidth = signal(0);
  protected readonly dragging = signal(false);

  protected readonly project = this.ws.openProject;
  /** Só o id: o objeto do projeto é outro a cada releitura. */
  private readonly openId = computed(() => this.project()?.id);
  protected readonly viewed = computed(() => {
    const view = this.ws.view();
    return view.kind === 'projeto' ? this.project()?.stages.find((s) => s.id === view.stage) : undefined;
  });
  protected readonly recording = computed(() => this.rec.state() === 'gravando' || this.rec.state() === 'parando');

  /** `projeto/etapa` que já mostraram documento nesta sessão: a divisão, uma vez feita, fica. */
  private readonly withDocument = signal<ReadonlyMap<string, boolean>>(new Map());
  private readonly key = computed(() => `${this.project()?.id}/${this.viewed()?.id}`);
  protected readonly hasDocument = computed(() => this.withDocument().get(this.key()) ?? false);
  /**
   * Documento e conversa lado a lado. Sempre na Reunião (o painel dela grava), na Arquitetura (as regras
   * vêm antes) e no Roadmap (o modo vem antes); nas outras, quando há documento ou pediram um trecho de
   * reunião. Enquanto a etapa nova carrega, fica o que estava, para a troca de etapa não piscar.
   */
  protected readonly split = linkedSignal<{ forced: boolean; known: boolean | undefined }, boolean>({
    source: () => ({
      forced: this.viewed()?.id === 'reunioes' || this.viewed()?.id === 'arquitetura' || this.viewed()?.id === 'roadmap' || this.nav.reading()?.projectId === this.project()?.id,
      known: this.withDocument().get(this.key()),
    }),
    computation: (s, previous) => s.forced || (s.known ?? previous?.value ?? false),
  });
  protected readonly conversationShown = computed(() => !this.split() || this.focus() !== 'documento');
  protected readonly documentShown = computed(() => this.split() && this.focus() !== 'conversa');
  protected readonly conversationWidth = computed(() => {
    const area = this.areaWidth();
    return Math.round(Math.max(CONVERSATION_MIN, Math.min(this.share() * area, area - DOCUMENT_MIN)));
  });
  protected readonly toggleTitle = computed(() => {
    if (!this.split()) return 'A etapa ainda não tem documento: a conversa ocupa a tela';
    return this.conversationShown() ? 'Esconder conversa (Ctrl+\\)' : 'Mostrar conversa (Ctrl+\\)';
  });
  protected readonly documentTitle = computed(() => {
    if (!this.split()) return 'A etapa ainda não tem documento';
    return this.documentShown() ? 'Esconder documento (Ctrl+Shift+\\)' : 'Mostrar documento (Ctrl+Shift+\\)';
  });
  protected readonly dividerTitle = computed(() => {
    if (this.focus() === 'documento') return 'Mostrar conversa';
    if (this.focus() === 'conversa') return 'Mostrar documento';
    return 'Arraste para ajustar; duplo clique volta ao padrão';
  });

  constructor() {
    effect(() => this.nameInput()?.nativeElement.select());
    effect(() => localStorage.setItem(FOCUS_KEY, this.focus()));
    // Pediram um trecho de reunião: o documento escondido volta para mostrar a transcrição.
    effect(() => {
      if (this.nav.reading() && untracked(this.focus) === 'conversa') this.focus.set('ambos');
    });
    effect(() => {
      const projectId = this.openId();
      untracked(() => {
        this.codeLinked.set(false);
        if (projectId) void this.checkCode(projectId);
      });
    });
    // A etapa tem documento? Relê ao trocar de etapa e quando uma execução termina, nunca no meio dela.
    effect(() => {
      const projectId = this.project()?.id;
      const stage = this.viewed()?.id;
      this.revision();
      if (projectId && stage) untracked(() => void this.checkDocument(projectId, stage));
    });
    const observer = new ResizeObserver(([entry]) => this.areaWidth.set(entry?.contentRect.width ?? 0));
    observer.observe(this.host.nativeElement);
    inject(DestroyRef).onDestroy(() => observer.disconnect());
  }

  /** Aprovada, esperando você, na tela agora ou ainda por fazer. O estado aparece também na etapa aberta. */
  protected railClass(stage: StageSummary): string {
    if (stage.status === 'aprovada') return 'feito';
    if (needsYou(stage.status)) return 'esperando';
    return stage.id === this.viewed()?.id ? 'vista' : '';
  }

  /**
   * Os ícones da barra (Ctrl+\ e Ctrl+Shift+\) escondem ou mostram cada um o seu lado. Esconder um
   * lado com o outro já escondido troca qual fica na tela, para nunca sobrar a tela vazia.
   */
  protected toggleConversation(): void {
    if (this.split()) this.focus.set(this.focus() === 'documento' ? 'ambos' : 'documento');
  }

  protected toggleDocument(): void {
    if (this.split()) this.focus.set(this.focus() === 'conversa' ? 'ambos' : 'conversa');
  }

  protected shortcut(event: KeyboardEvent): void {
    const backslash = event.code === 'Backslash' || event.code === 'IntlBackslash' || event.key === '\\';
    if (!event.ctrlKey || event.altKey || !backslash) return;
    event.preventDefault();
    if (event.shiftKey) this.toggleDocument();
    else this.toggleConversation();
  }

  /** Arrastar ajusta a largura; até a borda recolhe aquele lado. Um clique na alça recolhida traz o lado de volta. */
  protected startDrag(event: PointerEvent): void {
    if (event.button !== 0) return;
    event.preventDefault();
    const handle = event.currentTarget as HTMLElement;
    handle.setPointerCapture(event.pointerId);
    const box = this.host.nativeElement.getBoundingClientRect();
    const startX = event.clientX;
    let moved = false;
    const move = (e: PointerEvent) => {
      if (!moved && Math.abs(e.clientX - startX) < 3) return;
      moved = true;
      this.dragging.set(true);
      const conversation = box.right - e.clientX;
      if (e.clientX - box.left < COLLAPSE_AT) this.focus.set('conversa');
      else if (conversation < COLLAPSE_AT) this.focus.set('documento');
      else {
        this.focus.set('ambos');
        this.share.set(conversation / box.width);
      }
    };
    const end = () => {
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', end);
      handle.removeEventListener('pointercancel', end);
      this.dragging.set(false);
      if (moved) this.saveShare();
      else if (this.focus() !== 'ambos') this.focus.set('ambos');
    };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', end);
    handle.addEventListener('pointercancel', end);
  }

  protected resetWidth(): void {
    this.focus.set('ambos');
    this.share.set(DEFAULT_SHARE);
    localStorage.removeItem(SHARE_KEY);
  }

  /** Setas no divisor focado: a conversa cresce para a esquerda e encolhe para a direita. */
  protected nudge(event: KeyboardEvent): void {
    if (event.key === 'Enter' && this.focus() !== 'ambos') {
      this.focus.set('ambos');
      return;
    }
    const step = event.key === 'ArrowLeft' ? KEY_STEP : event.key === 'ArrowRight' ? -KEY_STEP : 0;
    if (!step || this.focus() !== 'ambos' || !this.areaWidth()) return;
    event.preventDefault();
    this.share.set((this.conversationWidth() + step) / this.areaWidth());
    this.saveShare();
  }

  /** Clicar na etapa que já está aberta volta ao documento dela, se o painel mostra outra coisa. */
  protected openStage(projectId: string, stage: StageId): void {
    if (stage === this.viewed()?.id) this.panel()?.back();
    void this.ws.open(projectId, stage);
  }

  protected openRecording(): void {
    const id = this.rec.projectId();
    if (!id) return;
    if (this.focus() === 'conversa') this.focus.set('ambos');
    void this.ws.open(id, 'reunioes');
  }

  protected closeMenu(event: Event): void {
    if (this.menuOpen() && !(event.target as Element).closest('.menu-host')) this.menuOpen.set(false);
  }

  protected startRename(): void {
    this.menuOpen.set(false);
    if (!this.project()?.archived) this.renaming.set(true);
  }

  protected async saveName(name: string): Promise<void> {
    const project = this.project();
    if (project && (await this.ws.rename(project.id, name))) this.renaming.set(false);
  }

  protected openBackup(): void {
    this.menuOpen.set(false);
    this.backingUp.set(true);
  }

  protected openRedaction(): void {
    this.menuOpen.set(false);
    this.redacting.set(true);
  }

  protected openVocabulary(): void {
    this.menuOpen.set(false);
    this.editingVocabulary.set(true);
  }

  protected openCode(): void {
    this.menuOpen.set(false);
    this.linkingCode.set(true);
  }

  protected codeClosed(projectId: string): void {
    this.linkingCode.set(false);
    void this.checkCode(projectId);
    this.changed(projectId);
  }

  private async checkCode(projectId: string): Promise<void> {
    await this.ws.run(async () => {
      const { linked } = await this.api.code.state(projectId);
      if (this.project()?.id === projectId) this.codeLinked.set(linked);
    });
  }

  protected openTemplate(): void {
    this.menuOpen.set(false);
    this.editingTemplate.set(true);
  }

  protected async archive(): Promise<void> {
    this.menuOpen.set(false);
    const project = this.project();
    if (project && (await this.confirm.ask({ title: `Arquivar "${project.name}"?`, text: 'A pasta e o histórico continuam no disco.', action: 'Arquivar' })))
      await this.ws.archive(project.id);
  }

  /** Guarda a largura que ficou na tela (já com os mínimos), não a do ponteiro. */
  private saveShare(): void {
    const area = this.areaWidth();
    if (!area) return;
    const share = this.conversationWidth() / area;
    this.share.set(share);
    localStorage.setItem(SHARE_KEY, share.toFixed(4));
  }

  /** A revisão em lote do documento vai para a conversa, que volta à tela se estava escondida. */
  protected sendReview(text: string): void {
    if (this.focus() === 'documento') this.focus.set('ambos');
    void this.chat()?.sendReview(text);
  }

  /** Uma execução terminou: o documento e o estado das etapas podem ter mudado. */
  protected changed(projectId: string): void {
    this.revision.set(this.revision() + 1);
    void this.ws.refresh(projectId);
  }

  private async checkDocument(projectId: string, stage: StageId): Promise<void> {
    const key = `${projectId}/${stage}`;
    if (this.withDocument().get(key)) return;
    await this.ws.run(async () => {
      const has = await this.api.projects.hasDocument(projectId, stage);
      this.withDocument.update((known) => new Map(known).set(key, has));
    });
  }
}

function readFocus(): Focus {
  const saved = localStorage.getItem(FOCUS_KEY);
  return saved === 'documento' || saved === 'conversa' ? saved : 'ambos';
}

function readShare(): number {
  const saved = Number(localStorage.getItem(SHARE_KEY));
  return saved > 0 && saved < 1 ? saved : DEFAULT_SHARE;
}
