import {
  afterEveryRender,
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  Injector,
  linkedSignal,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import type { StageId, StageVersion } from '../../../shared/contracts';
import { Confirm } from '../core/confirm';
import { LINTEL_API } from '../core/api';
import { pendingWork, stageMark, stageNote } from '../core/format';
import { icons } from '../core/icons';
import { providerIcons } from '../core/provider-icons';
import { Workspace } from '../core/workspace';
import { ItemDetails } from '../diagram/architecture-details';
import { MeetingNav } from '../meetings/meeting-nav';
import { AgendaPanel } from '../requirements/agenda-panel';
import { ChangePanel } from '../requirements/change-panel';
import { CoveragePanel } from '../requirements/coverage-panel';
import { clock, Recorder } from '../meetings/recorder';
import { StageMarkIcon } from '../shell/stage-mark';
import { ArtifactPanel } from './artifact-panel';
import type { TimeRef } from './markdown-view';
import { BackupDialog } from './backup-dialog';
import { RedactionDialog } from './redaction-dialog';
import { CodeDialog } from './code-dialog';
import { PdfTemplateDialog } from './pdf-template-dialog';
import { VocabularyDialog } from './vocabulary-dialog';
import { type ChatActivity, StageChat } from './stage-chat';
import { HunchCard } from './hunch-card';
import { HistoryTab } from './history-tab';
import { SourcesTab } from './sources-tab';

const SHARE_KEY = 'lintel.conversa';
/** O painel tem 400px; a pessoa pode alargar, sem deixar o documento com menos que o mínimo dele. */
const PANEL_MIN = 400;
const DOCUMENT_MIN = 360;
/** Arrastar o divisor até deixar o painel com menos que isto fecha o painel. */
const COLLAPSE_AT = 200;
/** Passo das setas no divisor focado. */
const KEY_STEP = 32;

type Tab = 'item' | 'conversa' | 'pendencias' | 'fontes' | 'historico';
const TAB_LABEL: Record<Tab, string> = { item: 'Detalhes', conversa: 'Conversa', pendencias: 'Pendências', fontes: 'Fontes', historico: 'Histórico' };

/** O convite do campo embaixo do documento. */
const ASK: Record<StageId, string> = {
  reunioes: 'Pergunte sobre as reuniões',
  ata: 'Peça uma mudança na ata',
  requisitos: 'Peça uma mudança nos requisitos',
  arquitetura: 'Peça uma mudança na arquitetura',
  roadmap: 'Peça uma mudança no roadmap',
};

/**
 * Projeto aberto: o documento da etapa na tela inteira e, à direita, o painel com a conversa, as
 * pendências, as fontes e o histórico. Ele começa fechado; o campo embaixo do documento, o botão da barra e o Ctrl+J abrem.
 */
@Component({
  selector: 'app-project-view',
  imports: [StageMarkIcon, StageChat, ArtifactPanel, AgendaPanel, ChangePanel, CoveragePanel, BackupDialog, CodeDialog, RedactionDialog, VocabularyDialog, PdfTemplateDialog, SourcesTab, HistoryTab, HunchCard, ItemDetails],
  host: {
    '(document:pointerdown)': 'closeMenu($event)',
    '(document:keydown)': 'shortcut($event)',
    '[class.arrastando]': 'dragging()',
  },
  template: `
    @if (project(); as p) {
      <header class="barra-app barra arrastar">
        @if (renaming()) {
          <input
            class="input titulo-input"
            data-testid="rename-input"
            [value]="p.name"
            (keydown.enter)="saveName($any($event.target).value)"
            (keydown.escape)="renaming.set(false); $event.preventDefault()"
            (blur)="renaming.set(false)"
            #nameInput
          />
        } @else {
          <h1 class="titulo" [title]="p.dir" (dblclick)="startRename()">{{ p.name }}</h1>
        }
        <nav class="trilho" aria-label="Etapas">
          @for (step of rail(); track step.stage.id) {
            @let stage = step.stage;
            <button
              class="passo"
              [attr.aria-label]="step.name"
              [attr.aria-current]="stage.id === viewed()?.id ? 'step' : null"
              [title]="step.name"
              (click)="openStage(p.id, stage.id)"
            >
              <app-stage-mark [mark]="step.mark" />
              <span class="rotulo">{{ stage.id === 'roadmap' ? 'Roadmap' : stage.label }}</span>
            </button>
          }
        </nav>
        <span class="espaco"></span>
        @if (recording()) {
          <button class="ao-vivo" data-testid="rec-titlebar" title="Voltar para a gravação" (click)="openRecording()">
            <span class="onda" aria-hidden="true">
              @for (bar of rec.wave(); track $index) {
                <i [style.transform]="'scaleY(' + (0.25 + bar * 0.0075) + ')'"></i>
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
          data-testid="toggle-conversation"
          [title]="toggleTitle()"
          [attr.aria-label]="toggleTitle()"
          [attr.aria-pressed]="open()"
          (click)="toggle()"
        >
          <svg viewBox="0 0 24 24">
            @if (open()) {
              <path class="faixa" [attr.d]="icons.panelPane" />
            }
            <path [attr.d]="icons.panel" />
          </svg>
          @if (!open() && activity()?.error) {
            <span class="sinal" data-testid="panel-signal" aria-hidden="true"></span>
          }
        </button>
      </header>

      <div class="corpo" [class.coberto]="covers()" [style.--detalhes.px]="open() && !covers() ? panelWidth() : null">
        <section class="documento encaixe" data-testid="document-column" #documento>
          @if (viewed(); as s) {
            <app-artifact-panel
              [projectId]="p.id"
              [stages]="p.stages"
              [viewed]="s.id"
              [revision]="revision()"
              (reviewed)="sendReview($event)"
              (generate)="startStage()"
              (openStage)="openStage(p.id, $event)"
              (approved)="advance($event)"
              [pending]="notice()"
              (resolvePending)="openPending()"
              (history)="openTab('historico')"
              (requirement)="openSource($event)"
            />
            @if (s.id === 'arquitetura') {
              <app-hunch-card [projectId]="p.id" [runId]="activity()?.run?.id ?? null" />
            }
            @if (docked(); as a) {
              <div class="doca" data-testid="dock" #doca>
                @if (a.run; as run) {
                  <div class="campo-doca estado" role="status">
                    <span class="texto">{{ a.error ? a.error + '.' : 'O ' + run.name + ' está escrevendo…' }}</span>
                    <button class="btn btn-ghost" data-testid="dock-open" (click)="openPanel()">Acompanhar</button>
                    <button class="btn" data-testid="dock-stop" (click)="stopRun(run.id)">Parar</button>
                  </div>
                } @else if (a.error) {
                  <div class="campo-doca estado" role="alert">
                    <svg class="icon alerta" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="icons.alert" /></svg>
                    <span class="texto">{{ a.error }}.</span>
                    <button class="btn btn-ghost" data-testid="dock-open" (click)="openPanel()">Ver</button>
                    @if (a.retry) {
                      <button class="btn" data-testid="dock-retry" (click)="retry()">Tentar de novo</button>
                    }
                  </div>
                } @else {
                  <button class="campo-doca pedir" data-testid="dock-ask" (click)="openPanel()">
                    <svg class="logo" viewBox="0 0 24 24" aria-hidden="true" [style.color]="logo(a).color">
                      <path [attr.d]="logo(a).path" [attr.fill-rule]="logo(a).rule" />
                    </svg>
                    <span class="texto">{{ ask[s.id] }}</span>
                    <kbd>Ctrl J</kbd>
                  </button>
                }
              </div>
            }
          }
        </section>
        @if (open() && !covers()) {
          <div
            class="divisor"
            data-testid="divider"
            role="separator"
            tabindex="0"
            aria-orientation="vertical"
            aria-label="Largura do painel"
            [attr.aria-valuenow]="panelWidth()"
            title="Arraste para ajustar; duplo clique volta ao padrão"
            (pointerdown)="startDrag($event)"
            (dblclick)="resetWidth()"
            (keydown)="nudge($event)"
          ></div>
        }
        <!-- Fechado, some da tela mas continua montado: o rascunho e a execução moram na conversa. -->
        <aside
          class="painel"
          data-testid="conversation-column"
          aria-label="Painel"
          [class.fora]="!open()"
          [style.width.px]="panelWidth()"
          [attr.tabindex]="covers() ? -1 : null"
          (keydown.escape)="escape($event)"
          #painel
        >
          <div class="abas">
            <div role="tablist" aria-label="Painel" (keydown)="switchTab($event)">
              @for (t of tabs(); track t) {
                <button
                  class="aba"
                  role="tab"
                  [id]="'aba-' + t"
                  [attr.data-testid]="t === 'pendencias' ? 'tab-pending' : 'tab-' + t"
                  [attr.aria-controls]="'painel-' + t"
                  [attr.aria-selected]="tab() === t"
                  [attr.tabindex]="tab() === t ? 0 : -1"
                  [attr.aria-label]="t === 'pendencias' && count() ? 'Pendências, ' + count() + ' por resolver' : null"
                  (click)="showTab(t)"
                >
                  {{ tabLabel[t] }}
                  @if (t === 'pendencias' && count()) {
                    <small data-testid="pending-count">{{ count() }}</small>
                  }
                </button>
              }
            </div>
            <span class="espaco"></span>
            <button class="btn btn-ghost icone" data-testid="panel-close" title="Fechar (Esc)" aria-label="Fechar o painel" (click)="closePanel()">
              <svg viewBox="0 0 24 24"><path [attr.d]="icons.x" /></svg>
            </button>
          </div>
          @if (item(); as it) {
            <app-item-details role="tabpanel" id="painel-item" aria-labelledby="aba-item" [class.fora]="tab() !== 'item'" [item]="it" [textOf]="textOf" (requirement)="openSource($event)" (all)="showDecisions()" (closed)="closeItem()" />
          }
          @if (viewed(); as s) {
            <app-sources-tab role="tabpanel" id="painel-fontes" aria-labelledby="aba-fontes" [class.fora]="tab() !== 'fontes'" [projectId]="p.id" [stages]="p.stages" [viewed]="s.id" [revision]="revision()" [active]="open() && tab() === 'fontes'" />
            <app-history-tab role="tabpanel" id="painel-historico" aria-labelledby="aba-historico" [class.fora]="tab() !== 'historico'" [projectId]="p.id" [stage]="s.id" [versions]="panel()?.versions() ?? []" [loaded]="panel()?.loaded() ?? false" [busy]="panel()?.busy() ?? false" [restored]="panel()?.restored() ?? false" [agentBusy]="!!activity()?.run" (restore)="restore($event)" />
            <app-stage-chat role="tabpanel" id="painel-conversa" aria-labelledby="aba-conversa" [class.fora]="tab() !== 'conversa'" [projectId]="p.id" [stage]="s.id" [stageLabel]="s.label" [hasDocument]="hasDocument()" [approved]="!ws.verification() && s.status === 'aprovada'" [codeLinked]="codeLinked()" (finished)="changed(p.id)" (activityChange)="activity.set($event)" />
          }
          <!-- Montado com o documento, mesmo atrás da Conversa: é dele a contagem do aviso e da aba. -->
          @if (requirements(); as r) {
            <div class="pendencias" role="tabpanel" id="painel-pendencias" aria-labelledby="aba-pendencias" [class.fora]="tab() !== 'pendencias'">
              @if (nothingPending()) {
                <div class="nada" data-testid="pending-empty">
                  <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="icons.check" /></svg>
                  <strong>Nada pendente</strong>
                  <span>O que precisar de você aparece aqui.</span>
                </div>
              }
              <app-change-panel [projectId]="p.id" [revision]="r.versions" [locked]="requirementsBusy()" (changed)="changeWithdrawn()" (time)="openTime($event)" />
              <app-coverage-panel [projectId]="p.id" [revision]="r.versions" [canAsk]="viewed()?.id === 'requisitos'" (ask)="sendReview($event)" (decided)="refreshAgenda()" (time)="openTime($event)" />
              <app-agenda-panel [projectId]="p.id" [revision]="r.versions" (time)="openTime($event)" />
            </div>
          }
        </aside>
      </div>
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
      flex-direction: column;
      flex: 1;
      min-width: 0;
      min-height: 0;
    }
    :host(.arrastando) {
      cursor: col-resize;
      user-select: none;
    }
    .corpo {
      display: flex;
      flex: 1;
      min-height: 0;
      /* Herdado pelo documento e pelas abas: palavra sem espaço quebra em vez de rolar a coluna para o lado. */
      overflow-wrap: break-word;
    }
    /* Não cabem os dois: o painel cobre o documento, que guarda a rolagem mas não recebe foco. */
    .coberto {
      position: relative;
    }
    .coberto .documento {
      visibility: hidden;
    }
    .coberto .painel {
      position: absolute;
      inset: 0;
    }
    .documento {
      background: var(--surface);
      display: flex;
      flex-direction: column;
      flex: 1;
      min-width: 0;
    }
    app-artifact-panel,
    app-stage-chat,
    app-item-details,
    .pendencias {
      flex: 1;
      min-height: 0;
    }
    .pendencias {
      overflow-y: auto;
      padding: var(--space-4) var(--space-4) var(--space-6);
    }
    .aba small {
      margin-left: 5px;
      color: var(--text-muted);
      font: var(--font-caption);
      font-variant-numeric: tabular-nums;
    }
    /* O campo embaixo do documento ocupa o próprio espaço: nunca cobre a revisão nem as versões. */
    .doca {
      display: flex;
      justify-content: center;
      padding: var(--space-2) var(--space-6) var(--space-4);
    }
    .campo-doca {
      display: flex;
      align-items: center;
      gap: var(--space-3);
      width: 100%;
      max-width: 520px;
      min-height: 46px;
      padding: 0 var(--space-4);
      border: 1px solid var(--border);
      border-radius: var(--radius-xl);
      background: var(--raised);
      box-shadow: var(--shadow-low);
      color: var(--text-muted);
      font: var(--font-ui);
      text-align: left;
    }
    .campo-doca.estado {
      padding-right: var(--space-2);
    }
    .pedir {
      cursor: pointer;
    }
    .pedir:hover {
      border-color: var(--border-strong);
    }
    .campo-doca .texto {
      flex: 1;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .campo-doca .logo {
      width: 16px;
      height: 16px;
      fill: currentColor;
    }
    .campo-doca .alerta {
      color: var(--warning);
    }
    .campo-doca kbd {
      color: var(--text-subtle);
      font: var(--font-mono);
    }
    .painel {
      display: flex;
      flex-direction: column;
      flex: none;
      min-width: 0;
      background: var(--canvas);
      animation: surgir 180ms var(--motion-easing);
    }
    .fora {
      display: none;
    }
    .abas {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      height: 56px;
      flex: none;
      padding: 0 var(--space-3);
      border-bottom: 1px solid var(--hair);
      container-type: inline-size;
    }
    .abas [role='tablist'] {
      display: flex;
      align-self: stretch;
      gap: 2px;
    }
    .aba {
      position: relative;
      padding: 0 9px;
      border: 0;
      background: transparent;
      color: var(--text-muted);
      font: var(--font-ui);
      white-space: nowrap;
      cursor: pointer;
    }
    .aba:hover,
    .aba[aria-selected='true'] {
      color: var(--text);
    }
    .aba[aria-selected='true']::after {
      content: '';
      position: absolute;
      left: 9px;
      right: 9px;
      bottom: -1px;
      height: 2px;
      background: var(--text);
    }
    /* App ampliado além de 200%: nem na área toda as abas cabem. Elas rolam, e o "×" continua à vista. */
    @container (max-width: 360px) {
      .abas [role='tablist'] {
        min-width: 0;
        overflow-x: auto;
        scrollbar-width: none;
      }
      .aba[aria-selected='true']::after {
        bottom: 0;
      }
    }
    /* A largura da própria barra decide se o trilho mostra os nomes; o z-index mantém o menu por cima da coluna. */
    .barra {
      position: relative;
      z-index: 3;
      container-type: inline-size;
      gap: var(--space-1);
      padding: 0 calc(var(--controles) + var(--space-2)) 0 20px;
    }
    /* Um filete de 1px entre o documento e o painel, com 9px de pega. */
    .divisor {
      position: relative;
      z-index: 2;
      flex: none;
      width: 1px;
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
    .painel-btn {
      position: relative;
    }
    .sinal {
      position: absolute;
      top: 4px;
      right: 4px;
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: var(--warning);
    }
    .painel-btn[aria-pressed='true'] {
      background: var(--selected);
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
      gap: 2px;
      flex: none;
    }
    .passo {
      display: flex;
      align-items: center;
      gap: 6px;
      height: 28px;
      padding: 0 var(--space-2);
      border: 0;
      border-radius: var(--radius-md);
      background: transparent;
      color: var(--text-muted);
      font: var(--font-ui);
      white-space: nowrap;
      cursor: pointer;
      transition: background var(--motion-fast) var(--motion-easing);
    }
    .passo:hover {
      background: var(--hover);
      color: var(--text);
    }
    .passo[aria-current] {
      background: var(--selected);
      color: var(--text);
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
    /* Só transform: animar a altura refaria o layout a cada quadro. */
    .onda i {
      height: 100%;
      width: 2px;
      border-radius: 1px;
      background: var(--danger);
      transition: transform var(--motion-fast) linear;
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
  protected readonly tabLabel = TAB_LABEL;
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
  protected readonly panel = viewChild(ArtifactPanel);
  private readonly sources = viewChild(SourcesTab);
  private readonly change = viewChild(ChangePanel);
  private readonly coverage = viewChild(CoveragePanel);
  private readonly agenda = viewChild(AgendaPanel);

  /** Largura que a pessoa escolheu, como fração da área; null é o padrão. */
  private readonly share = signal(readShare());
  private readonly areaWidth = signal(0);
  /** Cobrir o documento tira o divisor da tela, e com ele o fim do arraste. */
  protected readonly dragging = linkedSignal({ source: () => this.covers(), computation: () => false });
  private readonly injector = inject(Injector);
  private readonly painel = viewChild<ElementRef<HTMLElement>>('painel');
  private readonly doca = viewChild<ElementRef<HTMLElement>>('doca');
  private readonly documento = viewChild<ElementRef<HTMLElement>>('documento');
  protected readonly ask = ASK;
  /** O que a conversa contou de si, para o painel fechado mostrar. */
  protected readonly activity = signal<ChatActivity | null>(null);

  protected readonly project = this.ws.openProject;
  /** Só o id: o objeto do projeto é outro a cada releitura. */
  private readonly openId = computed(() => this.project()?.id);
  protected readonly viewed = computed(() => {
    const view = this.ws.view();
    return view.kind === 'projeto' ? this.project()?.stages.find((s) => s.id === view.stage) : undefined;
  });
  /** O sinal de cada etapa e o nome dela com o estado, os mesmos do início e da paleta. */
  protected readonly rail = computed(() => {
    const stages = this.project()?.stages ?? [];
    return stages.map((stage) => {
      const note = stageNote(stage, stages);
      return { stage, mark: stageMark(stage, stages), name: note ? `${stage.label}: ${note.toLowerCase()}` : stage.label };
    });
  });
  protected readonly recording = computed(() => this.rec.state() === 'gravando' || this.rec.state() === 'parando');

  /** `projeto/etapa` que já mostraram documento nesta sessão: a divisão, uma vez feita, fica. */
  private readonly withDocument = signal<ReadonlyMap<string, boolean>>(new Map());
  private readonly key = computed(() => `${this.project()?.id}/${this.viewed()?.id}`);
  protected readonly hasDocument = computed(() => this.withDocument().get(this.key()) ?? false);
  /** Fechado a cada etapa aberta. */
  protected readonly open = linkedSignal({ source: this.key, computation: () => false });
  /** Com o app muito ampliado não cabem os dois mínimos: um de cada vez, na área toda. */
  protected readonly covers = computed(() => this.open() && this.areaWidth() > 0 && this.areaWidth() < PANEL_MIN + DOCUMENT_MIN);
  protected readonly panelWidth = computed(() => {
    const area = this.areaWidth();
    const share = this.share();
    if (this.covers()) return area;
    if (!area || share === null) return PANEL_MIN;
    return Math.round(Math.max(PANEL_MIN, Math.min(share * area, area - DOCUMENT_MIN)));
  });
  protected readonly requirements = computed(() => this.panel()?.requirements() ?? null);
  protected readonly item = computed(() => this.panel()?.item() ?? null);
  private readonly itemId = computed(() => this.item()?.node.id ?? null);
  protected readonly textOf = (id: string): string => this.panel()?.textOf(id) ?? '';
  /** Como o `open`, volta à Conversa a cada etapa aberta. */
  private readonly chosenTab = linkedSignal({ source: this.key, computation: (): Tab => 'conversa' });
  /** Pendências só existe onde há documento de requisitos. */
  protected readonly tabs = computed((): Tab[] => [...(this.item() ? ['item' as const] : []), 'conversa', ...(this.requirements() ? ['pendencias' as const] : []), 'fontes', 'historico']);
  /** Se a aba escolhida deixa de existir, quem está na frente é a Conversa. */
  protected readonly tab = computed((): Tab => (this.tabs().includes(this.chosenTab()) ? this.chosenTab() : 'conversa'));
  /** O agente está mexendo nos requisitos. */
  protected readonly requirementsBusy = computed(() => this.project()?.stages.find((s) => s.id === 'requisitos')?.status === 'rodando');
  private readonly counts = computed(() =>
    this.requirements()
      ? [this.change()?.pending() ?? 0, this.coverage()?.pending() ?? 0, this.agenda()?.pending() ?? 0]
      : [0, 0, 0],
  );
  protected readonly count = computed(() => this.counts().reduce((sum, n) => sum + n, 0));
  /** Só depois das três leituras: antes, "Nada pendente" seria um palpite. */
  protected readonly nothingPending = computed(() => [this.change(), this.coverage(), this.agenda()].every((section) => section?.clear()));
  /** O aviso no alto do documento: com o painel fechado, ou noutra aba, as pendências não ficam escondidas. */
  protected readonly notice = computed(() => {
    if (!this.count() || (this.open() && this.tab() === 'pendencias')) return null;
    const [change, coverage, agenda] = this.counts();
    const parts = [
      change && (change === 1 ? '1 requisito para aprovar' : `${change} requisitos para aprovar`),
      coverage && (coverage === 1 ? '1 fala sem requisito' : `${coverage} falas sem requisito`),
      agenda && (agenda === 1 ? '1 pergunta ou pendência em aberto' : `${agenda} perguntas e pendências em aberto`),
    ].filter((part): part is string => !!part);
    return parts.length === 1 ? parts[0]! : `${parts.slice(0, -1).join(', ')} e ${parts.at(-1)}`;
  });
  protected readonly toggleTitle = computed(() => {
    // Com Pendências à frente, o Ctrl+J traz a Conversa em vez de fechar.
    if (this.open()) return this.tab() === 'conversa' ? 'Fechar o painel (Ctrl+J)' : 'Fechar o painel';
    const error = this.activity()?.error;
    return error ? `Abrir o painel (Ctrl+J): ${error}` : 'Abrir o painel (Ctrl+J)';
  });
  /**
   * O que o campo embaixo do documento mostra, com o painel fechado. Etapa sem documento tem o "Gerar"
   * no lugar dele, a não ser que um pedido esteja rodando ou tenha falhado. A Reunião gravando já tem
   * os controles dela na tela.
   */
  protected readonly docked = computed(() => {
    const activity = this.activity();
    if (this.open() || !activity) return null;
    if (activity.run || activity.error) return activity;
    if (this.viewed()?.id === 'reunioes') return this.recording() ? null : activity;
    return this.hasDocument() ? activity : null;
  });

  constructor() {
    effect(() => this.nameInput()?.nativeElement.select());
    effect(() => {
      const id = this.itemId();
      untracked(() => this.showItem(id));
    });
    // Um trecho pedido (uma nota, a origem de um requisito, a busca) abre as Fontes.
    let seen = this.nav.reading()?.seq;
    effect(() => {
      const reading = this.nav.reading();
      if (!reading || reading.seq === seen) return;
      seen = reading.seq;
      untracked(() => this.readingArrived(reading));
    });
    // O aviso de envio mora no painel: fechado, a pessoa não o veria.
    effect(() => {
      if (!this.activity()?.consent) return;
      untracked(() => {
        if (this.open() && this.tab() === 'conversa') return;
        this.chosenTab.set('conversa');
        this.open.set(true);
        // O aviso abriu com o painel escondido, onde não recebe foco.
        this.whenDrawn(() => this.painel()?.nativeElement.querySelector<HTMLElement>('dialog[open] .btn')?.focus());
      });
    });
    // O campo embaixo troca de botões sozinho (parou, terminou, falhou): o foco de teclado segue nele.
    effect(() => {
      this.docked();
      if (!this.doca()?.nativeElement.contains(document.activeElement)) return;
      this.whenDrawn(() => {
        if (document.activeElement === document.body) this.focusOutside();
      });
    });
    // Cobrindo o documento, o painel é a tela: o foco que ficou atrás dele, ou em lugar nenhum (o controle
    // sumiu, um diálogo do documento fechou), vem para a aba. Quem pede foco ao desenhar pede depois disto.
    afterEveryRender({ read: () => this.keepFocus() });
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

  /** Ctrl+J, o botão da barra e o Ctrl+\ de sempre: abre na conversa, com o campo focado, ou fecha. */
  protected shortcut(event: KeyboardEvent): void {
    if (event.key === 'Escape') return this.escapeOutside(event);
    if (!event.ctrlKey || event.altKey || event.shiftKey || event.repeat) return;
    const backslash = event.code === 'Backslash' || event.code === 'IntlBackslash' || event.key === '\\';
    if (!backslash && event.key.toLowerCase() !== 'j') return;
    event.preventDefault();
    // Com uma pergunta, um diálogo ou a busca na frente, nada muda atrás.
    if (this.blocked()) return;
    if (this.open() && this.tab() === 'conversa') this.closePanel();
    else this.openPanel();
  }

  /** Esc fora do painel: fecha o menu da barra; cobrindo o documento, com o foco na barra ou em lugar nenhum, é do painel. */
  private escapeOutside(event: KeyboardEvent): void {
    if (event.defaultPrevented || this.blocked()) return;
    const ours = event.target === document.body || this.host.nativeElement.contains(event.target as Node);
    if (this.menuOpen() || (this.covers() && ours)) this.escape(event);
  }

  /** Uma pergunta, um diálogo ou a busca está na frente. */
  private blocked(): boolean {
    return !!this.confirm.question() || !!document.querySelector('dialog[open], [data-testid="palette"]');
  }

  private keepFocus(): void {
    if (!this.covers() || this.blocked()) return;
    const focused = document.activeElement;
    if (!focused || focused === document.body || this.documento()?.nativeElement.contains(focused)) this.focusTab(this.tab());
  }

  protected toggle(): void {
    if (this.open()) this.closePanel();
    else this.openPanel();
  }

  protected openPanel(): void {
    this.chosenTab.set('conversa');
    this.open.set(true);
    // Só dá para focar e rolar depois que o painel aparece.
    this.whenDrawn(() => {
      this.chat()?.reveal();
      this.chat()?.focusComposer();
    });
  }

  /** "Resolver", no aviso do documento. */
  protected openPending(): void {
    this.openTab('pendencias');
  }

  /** Abre o painel numa aba, com o foco nela. */
  protected openTab(tab: Tab): void {
    this.open.set(true);
    this.showTab(tab);
    this.whenDrawn(() => this.focusTab(tab));
  }

  /** O requisito citado pelo documento aparece nas Fontes, sem tirar o documento da tela. */
  protected openSource(requirement: string): void {
    this.openTab('fontes');
    this.sources()?.showRequirement(requirement);
  }

  /** Na Reunião a transcrição é o próprio documento; nas outras etapas ela abre nas Fontes. */
  private readingArrived(reading: NonNullable<ReturnType<MeetingNav['reading']>>): void {
    if (reading.projectId !== this.openId()) return;
    if (this.viewed()?.id === 'reunioes') {
      if (this.covers()) this.closePanel();
      return;
    }
    const focused = globalThis.document?.activeElement ?? null;
    // O foco só acompanha se estava no painel (o que o tinha pode sumir) ou em lugar nenhum.
    const follow = !focused || focused === document.body || !!this.painel()?.nativeElement.contains(focused);
    this.open.set(true);
    this.chosenTab.set('fontes');
    if (follow) this.whenDrawn(() => this.focusTab('fontes'));
  }

  protected restore(version: StageVersion): void {
    void this.panel()?.restore(version);
  }

  protected showTab(tab: Tab): void {
    this.chosenTab.set(tab);
    if (tab === 'pendencias') this.refreshAgenda();
    // Escondida, a conversa perde a rolagem.
    else if (tab === 'conversa') this.whenDrawn(() => this.chat()?.reveal());
  }

  protected switchTab(event: KeyboardEvent): void {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const tabs = this.tabs();
    const step = event.key === 'ArrowLeft' ? tabs.length - 1 : 1;
    const next = event.key === 'Home' ? tabs[0]! : event.key === 'End' ? tabs.at(-1)! : tabs[(tabs.indexOf(this.tab()) + step) % tabs.length]!;
    this.showTab(next);
    this.focusTab(next);
  }

  private focusTab(tab: Tab): void {
    this.painel()?.nativeElement.querySelector<HTMLElement>(`#aba-${tab}`)?.focus();
  }

  protected refreshAgenda(): void {
    void this.agenda()?.refresh();
  }

  protected changeWithdrawn(): void {
    this.panel()?.changeWithdrawn();
  }

  protected openTime(ref: TimeRef): void {
    this.panel()?.openTime(ref);
  }

  /** Escolher um item mostra os detalhes dele, sem tirar o foco do diagrama. */
  private showItem(id: string | null): void {
    if (id === null) return;
    this.chosenTab.set('item');
    this.open.set(true);
  }

  /** Sai dos detalhes e deixa o painel aberto; cobrindo o documento, volta ao diagrama. */
  protected closeItem(): void {
    if (this.covers()) {
      this.open.set(false);
      // A caixa só recebe o foco depois que o documento reaparece.
      this.whenDrawn(() => {
        this.panel()?.closeItem(true);
        // Sem a caixa à vista (outra vista da etapa). O navegador só solta o foco do painel escondido depois.
        const focused = document.activeElement;
        if (focused === document.body || this.painel()?.nativeElement.contains(focused)) this.focusOutside();
      });
      return;
    }
    const inside = this.painel()?.nativeElement.contains(document.activeElement) ?? false;
    this.panel()?.closeItem(true);
    if (!inside) return;
    // Sem a caixa à vista (outra vista da etapa), o foco fica na aba.
    this.whenDrawn(() => {
      if (document.activeElement === document.body) this.focusTab(this.tab());
    });
  }

  protected showDecisions(): void {
    if (this.covers()) this.open.set(false);
    this.panel()?.closeItem();
    this.panel()?.archView.set('decisoes');
    this.whenDrawn(() => this.host.nativeElement.querySelector<HTMLElement>('[data-testid="arch-view-decisoes"]')?.focus());
  }

  protected closePanel(): void {
    const inside = (this.covers() && document.activeElement === document.body) || (this.painel()?.nativeElement.contains(document.activeElement) ?? false);
    this.panel()?.closeItem();
    this.open.set(false);
    // O foco não pode sumir junto com o painel.
    if (!inside) return;
    this.whenDrawn(() => this.focusOutside());
  }

  /** Sem o campo embaixo (etapa sem documento), o foco vai para o botão da barra. */
  private focusOutside(): void {
    const next = this.doca()?.nativeElement.querySelector('button')
      ?? this.host.nativeElement.querySelector<HTMLElement>('[data-testid="toggle-conversation"]');
    next?.focus();
  }

  /** Esc fecha o painel, a não ser que seja de um diálogo ou de um seletor aberto dentro dele. */
  protected escape(event: Event): void {
    if (event.defaultPrevented || (event.target as Element).closest('dialog')) return;
    if (this.menuOpen()) {
      event.preventDefault();
      const host = this.host.nativeElement.querySelector<HTMLElement>('.barra .menu-host');
      // O item focado some com o menu: o foco volta ao botão.
      if (host?.contains(document.activeElement)) host.querySelector('button')?.focus();
      return this.menuOpen.set(false);
    }
    // Este Esc é do seletor aberto: a tela ampliada, que escuta no documento, também não sai por ele.
    const picker = this.painel()?.nativeElement.querySelector('[aria-haspopup][aria-expanded="true"]');
    if (picker?.checkVisibility({ visibilityProperty: true })) return event.preventDefault();
    // Cobrindo, o painel está na frente da tela ampliada e sai antes dela; ao lado, ela sai primeiro, pelo Esc do documento.
    if (this.covers()) event.preventDefault();
    else if (this.host.nativeElement.querySelector('app-diagram-view.ampliado')) return;
    if (this.item()) this.closeItem();
    else this.closePanel();
  }

  private whenDrawn(run: () => void): void {
    afterNextRender(run, { injector: this.injector });
  }

  protected startStage(): void {
    this.chosenTab.set('conversa');
    this.open.set(true);
    this.whenDrawn(() => this.chat()?.startStage());
  }

  /** Aprovou: a tela vai para a etapa seguinte e, se falta gerar ou atualizar, o agente já começa. */
  protected advance(stage: StageId): void {
    const project = this.project();
    const at = project?.stages.findIndex((s) => s.id === stage) ?? -1;
    const next = at < 0 ? undefined : project!.stages[at + 1];
    // Aprovou uma versão feita antes de a anterior mudar: ela já nasce desatualizada, e a barra diz isso.
    if (!next || project!.stages[at]!.status !== 'aprovada') return;
    const work = pendingWork(next);
    void this.ws.open(project!.id, next.id);
    if (!work) {
      // O campo que tinha o foco saiu da tela.
      this.whenDrawn(() => this.host.nativeElement.querySelector<HTMLElement>('.trilho [aria-current]')?.focus());
      return;
    }
    this.chosenTab.set('conversa');
    this.open.set(true);
    this.whenDrawn(() => void this.chat()?.generate(work === 'atualiza'));
  }

  protected retry(): void {
    this.openPanel();
    void this.chat()?.retryRun();
  }

  protected stopRun(runId: string): void {
    void this.chat()?.cancel(runId);
  }

  protected logo(activity: ChatActivity) {
    return providerIcons[activity.provider];
  }

  /** Arrastar ajusta a largura do painel; até a borda, fecha. */
  protected startDrag(event: PointerEvent): void {
    if (event.button !== 0) return;
    event.preventDefault();
    const handle = event.currentTarget as HTMLElement;
    handle.setPointerCapture(event.pointerId);
    const box = this.host.nativeElement.getBoundingClientRect();
    const startX = event.clientX;
    let moved = false;
    let narrow = false;
    const move = (e: PointerEvent) => {
      if (!moved && Math.abs(e.clientX - startX) < 3) return;
      moved = true;
      this.dragging.set(true);
      const width = box.right - e.clientX;
      narrow = width < COLLAPSE_AT;
      if (!narrow) this.share.set(width / box.width);
    };
    const end = () => {
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', end);
      handle.removeEventListener('pointercancel', end);
      this.dragging.set(false);
      if (narrow) this.closePanel();
      else if (moved) this.saveShare();
    };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', end);
    handle.addEventListener('pointercancel', end);
  }

  protected resetWidth(): void {
    this.share.set(null);
    localStorage.removeItem(SHARE_KEY);
  }

  /** Setas no divisor focado: o painel cresce para a esquerda e encolhe para a direita. */
  protected nudge(event: KeyboardEvent): void {
    const step = event.key === 'ArrowLeft' ? KEY_STEP : event.key === 'ArrowRight' ? -KEY_STEP : 0;
    if (!step || !this.areaWidth()) return;
    event.preventDefault();
    this.share.set((this.panelWidth() + step) / this.areaWidth());
    this.saveShare();
  }

  protected openStage(projectId: string, stage: StageId): void {
    void this.ws.open(projectId, stage);
  }

  protected openRecording(): void {
    const id = this.rec.projectId();
    if (!id) return;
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
    const share = this.panelWidth() / area;
    this.share.set(share);
    localStorage.setItem(SHARE_KEY, share.toFixed(4));
  }

  /** A revisão em lote do documento vai para a conversa, e o painel abre para mostrá-la. */
  protected sendReview(text: string): void {
    this.chosenTab.set('conversa');
    this.open.set(true);
    this.whenDrawn(() => void this.chat()?.sendReview(text));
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

function readShare(): number | null {
  const saved = Number(localStorage.getItem(SHARE_KEY));
  return saved > 0 && saved < 1 ? saved : null;
}
