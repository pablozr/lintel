import { Component, computed, effect, type ElementRef, inject, signal, untracked, viewChild, viewChildren } from '@angular/core';
import type { ProjectSummary, SearchHit, StageSummary } from '../../../shared/contracts';
import { stillLast } from '../core/last-click';
import { LINTEL_API } from '../core/api';
import { errorMessage, formatDate, progressLabel, stageMark, stageNote } from '../core/format';
import { icons } from '../core/icons';
import { Workspace } from '../core/workspace';
import { LineSearch } from '../meetings/line-search';
import { MeetingNav } from '../meetings/meeting-nav';
import { clock } from '../meetings/recorder';
import { StageMarkIcon } from './stage-mark';
import { StageRing } from './stage-ring';
import { byGroup, emptyText, matches, pieces } from './palette-text';

interface Entry {
  group: string;
  label: string;
  hint: string;
  /** Projeto e etapa trazem o próprio sinal no lugar do ícone. */
  icon?: keyof typeof icons;
  run: () => void;
  /** Uma fala achada: ocupa duas linhas. */
  hit?: SearchHit;
  /** Um projeto: mostra o anel e a etapa, como na sidebar. */
  project?: ProjectSummary;
  stage?: StageSummary;
}

/** Paleta Ctrl+K: projetos, etapas do projeto aberto, as ações do app e as falas das reuniões. */
@Component({
  selector: 'app-palette',
  imports: [StageRing, StageMarkIcon],
  host: { '(document:keydown)': 'onKey($event)' },
  template: `
    @if (ws.paletteOpen()) {
      <!-- Sem o preventDefault, o clique no fundo levaria o foco para a página depois de devolvido. -->
      <div class="fundo" (pointerdown)="$event.preventDefault(); close()"></div>
      <div class="paleta" role="dialog" aria-label="Buscar" data-testid="palette">
        <div class="campo">
          <svg class="icon" viewBox="0 0 24 24"><path [attr.d]="icons.search" /></svg>
          <input
            #field
            placeholder="Projeto, etapa ou algo que alguém disse"
            aria-label="Buscar"
            [value]="query()"
            (input)="setQuery($any($event.target).value)"
            (focus)="remember($event)"
          />
        </div>
        @if (search.result().speakers.length) {
          <div class="filtros" role="group" aria-label="Filtrar falas">
            <label>
              Falante
              <select class="input" data-testid="search-speaker" (change)="setSpeaker($any($event.target).value)">
                <option value="" [selected]="!speaker()">Todos</option>
                @for (name of search.result().speakers; track name) {
                  <option [value]="name" [selected]="speaker() === name">{{ name }}</option>
                }
              </select>
            </label>
            <label>
              De
              <input class="input" type="date" data-testid="search-from" [value]="from()" (change)="setFrom($any($event.target).value)" />
            </label>
            <label>
              Até
              <input class="input" type="date" data-testid="search-to" [value]="to()" (change)="setTo($any($event.target).value)" />
            </label>
          </div>
        }
        <ul class="resultados" role="listbox" aria-label="Resultados">
          @for (entry of results(); track $index; let i = $index) {
            @if (i === 0 || results()[i - 1]?.group !== entry.group) {
              <li class="grupo" role="presentation">{{ entry.group }}</li>
            }
            <li
              role="option"
              #opcao
              [attr.aria-selected]="i === index()"
              [class.ativo]="i === index()"
              (pointerenter)="index.set(i)"
              (click)="choose(entry)"
            >
              <span class="sinal">
                @if (entry.project; as project) {
                  <app-stage-ring [project]="project" [open]="ws.openProject()?.id === project.id" />
                } @else if (entry.stage; as stage) {
                  <app-stage-mark [mark]="stageMark(stage, ws.openProject()?.stages ?? [])" />
                } @else if (entry.icon) {
                  <svg class="icon" viewBox="0 0 24 24"><path [attr.d]="icons[entry.icon]" /></svg>
                }
              </span>
              @if (entry.hit; as hit) {
                <span class="fala" data-testid="search-hit">
                  <span class="trecho">
                    @for (piece of pieces(hit.excerpt, query()); track $index) {
                      @if (piece.hit) {<mark>{{ piece.text }}</mark>} @else {<ng-container>{{ piece.text }}</ng-container>}
                    }
                  </span>
                  <span class="quem">
                    <span class="onde">{{ hit.speaker }} · {{ hit.projectName }}{{ hit.archived ? ' (arquivado)' : '' }} · {{ date(hit.startedAt) }}</span>
                    <time>{{ clock(hit.start) }}</time>
                  </span>
                </span>
              } @else {
                <span class="rotulo">{{ entry.label }}</span>
                <span class="dica">{{ entry.hint || note(entry) }}</span>
              }
            </li>
          }
          @if (search.result().more) {
            <li class="nada caption" role="presentation">Só as 50 falas das reuniões mais recentes. Refine a busca.</li>
          }
        </ul>
        @if (!results().length) {
          <p class="nada" role="status">{{ searching() ? 'Buscando nas falas…' : empty() }}</p>
        }
        <div class="atalhos" aria-hidden="true">
          <span><kbd>↑</kbd><kbd>↓</kbd> navegar</span>
          <span><kbd>↵</kbd> abrir</span>
          <span><kbd>Esc</kbd> fechar</span>
        </div>
      </div>
    }
  `,
  styles: `
    .fundo {
      position: fixed;
      inset: 0;
      z-index: 50;
      background: var(--scrim);
    }
    .paleta {
      animation: surgir 140ms var(--motion-easing);
      position: fixed;
      z-index: 51;
      top: min(16vh, 140px);
      left: 50%;
      transform: translateX(-50%);
      width: min(580px, calc(100vw - 48px));
      border: 1px solid var(--border);
      border-radius: var(--radius-xl);
      background: var(--raised);
      box-shadow: var(--shadow-float);
      overflow: hidden;
    }
    .campo {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      height: 52px;
      padding: 0 20px;
      border-bottom: 1px solid var(--hair);
      color: var(--text-subtle);
    }
    .campo input {
      flex: 1;
      border: 0;
      outline: 0;
      background: transparent;
      font: 400 15px/22px var(--font-sans);
      color: var(--text);
    }
    .campo input::placeholder {
      color: var(--text-subtle);
    }
    .filtros {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2) var(--space-3);
      padding: var(--space-2) var(--space-4);
      border-bottom: 1px solid var(--hair);
      font: var(--font-caption);
      color: var(--text-muted);
    }
    .filtros label {
      display: flex;
      align-items: center;
      gap: var(--space-2);
    }
    .filtros .input {
      width: auto;
      max-width: 160px;
    }
    .resultados {
      margin: 0;
      padding: 0 var(--space-2) var(--space-2);
      list-style: none;
      max-height: min(480px, calc(100vh - 280px));
      overflow-y: auto;
      scroll-padding: var(--space-2);
    }
    .atalhos {
      display: flex;
      gap: var(--space-4);
      padding: var(--space-2) var(--space-4);
      border-top: 1px solid var(--hair);
      font: var(--font-caption);
      color: var(--text-subtle);
    }
    .atalhos span {
      display: inline-flex;
      align-items: center;
      gap: var(--space-1);
    }
    .resultados:empty {
      display: none;
    }
    .grupo {
      padding: var(--space-3) var(--space-3) var(--space-1);
      font: var(--font-caption);
      color: var(--text-muted);
    }
    [role='option'] {
      display: flex;
      align-items: center;
      gap: var(--space-3);
      min-height: 40px;
      padding: 0 var(--space-3);
      border-radius: var(--radius-md);
      font: var(--font-ui);
      color: var(--text);
      cursor: pointer;
    }
    /* Anel, sinal e ícone no mesmo eixo: os nomes começam todos na mesma coluna. */
    .sinal {
      flex: none;
      display: grid;
      place-items: center;
      width: 28px;
      color: var(--text-muted);
    }
    [role='option'].ativo {
      --text-subtle: var(--text-muted);
      background: var(--selected);
    }
    [role='option']:has(.fala) {
      align-items: flex-start;
      padding-block: var(--space-2);
    }
    .fala {
      flex: 1;
      min-width: 0;
      display: grid;
      gap: var(--space-1);
    }
    .quem {
      display: flex;
      gap: var(--space-2);
      font: var(--font-caption);
      color: var(--text-subtle);
    }
    .onde {
      flex: 1;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .quem time {
      font-family: var(--font-mono);
    }
    /* Duas linhas: numa fala curta a palavra achada pode estar no fim, e não pode sumir no corte. */
    .trecho {
      display: -webkit-box;
      -webkit-box-orient: vertical;
      -webkit-line-clamp: 2;
      overflow: hidden;
      overflow-wrap: anywhere;
    }
    mark {
      border-radius: var(--radius-sm);
      background: var(--mark);
      color: var(--mark-ink);
    }
    .rotulo {
      flex: 1;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .dica {
      font: var(--font-caption);
      color: var(--text-subtle);
    }
    .nada {
      padding: var(--space-3) var(--space-4);
      font: var(--font-caption);
      color: var(--text-muted);
    }
    p.nada {
      margin: 0;
      padding: var(--space-6);
      text-align: center;
      font: var(--font-body);
    }
  `,
})
export class Palette {
  protected readonly ws = inject(Workspace);
  protected readonly icons = icons;
  protected readonly query = signal('');
  protected readonly index = signal(0);
  protected readonly speaker = signal('');
  protected readonly from = signal('');
  protected readonly to = signal('');
  private readonly nav = inject(MeetingNav);
  protected readonly search = new LineSearch(inject(LINTEL_API).search, (error) => this.ws.error.set(errorMessage(error)));
  protected readonly clock = clock;
  protected readonly stageMark = stageMark;
  protected readonly date = formatDate;
  protected readonly pieces = pieces;
  /** Quem tinha o foco antes da paleta, para devolver ao fechar. */
  private returnTo: HTMLElement | null = null;
  private readonly filtering = computed(() => !!(this.speaker() || this.from() || this.to()));
  protected readonly searching = computed(() => this.search.pending() && (this.filtering() || !!this.query().trim()));
  private readonly field = viewChild<ElementRef<HTMLInputElement>>('field');
  private readonly options = viewChildren<ElementRef<HTMLLIElement>>('opcao');

  private readonly entries = computed(() => {
    const open = this.ws.openProject();
    const stages: Entry[] = (open?.stages ?? []).map((stage) => ({
      group: `Etapas de ${open!.name}`,
      label: stage.label,
      hint: '',
      stage,
      run: () => void this.ws.open(open!.id, stage.id),
    }));
    const projects: Entry[] = this.ws.projects().map((project) => ({
      group: 'Projetos',
      label: project.name,
      hint: project.archived ? 'Arquivado' : '',
      project,
      run: () => void this.ws.open(project.id),
    }));
    const actions: Entry[] = [
      { group: 'Ações', label: 'Novo projeto', hint: '', icon: 'plus', run: () => void this.ws.createFromFolder() },
      ...(open
        ? [{ group: 'Ações', label: 'Gravar reunião', hint: open.name, icon: 'mic' as const, run: () => void this.ws.open(open.id, 'reunioes') }]
        : []),
      { group: 'Ações', label: 'Configurações', hint: '', icon: 'settings', run: () => this.ws.show({ kind: 'configuracoes' }) },
    ];
    return { projects, stages, actions };
  });

  /** Com filtro de fala ligado, a lista é só de falas. */
  protected readonly results = computed(() => {
    const query = this.query().trim();
    const lines: Entry[] = this.search.result().hits.map((hit) => ({
      group: 'Falas',
      label: hit.excerpt,
      hint: '',
      icon: 'mic',
      hit,
      run: () => this.openLine(hit),
    }));
    if (this.filtering()) return lines;
    const { projects, stages, actions } = this.entries();
    const found = (list: Entry[]) => (query ? list.filter((e) => matches(`${e.label} ${e.hint}`, query)) : list);
    return byGroup(found(projects), found(stages), found(actions), lines);
  });
  protected readonly empty = computed(() => emptyText(this.query(), this.filtering()));

  constructor() {
    effect(() => this.field()?.nativeElement.focus());
    // Abrir a paleta já pergunta: traz os falantes do filtro e põe o índice em dia.
    effect(() => {
      const open = this.ws.paletteOpen();
      const input = { text: this.query().trim(), speaker: this.speaker() || null, from: this.from() || null, to: this.to() || null };
      untracked(() => (open ? this.search.ask(input) : this.search.stop()));
    });
  }

  /** Onde o projeto está, ou o estado da etapa. */
  protected note({ project, stage }: Entry): string {
    return project ? progressLabel(project) : stage ? stageNote(stage, this.ws.openProject()?.stages ?? []) : '';
  }

  private openLine(hit: SearchHit): void {
    // A etapa antes do trecho: pedido com outra na tela, ele abriria as Fontes dela por um instante.
    // Outro projeto já tira a transcrição da tela: a pergunta vem antes de sair dela.
    this.nav.leaving(hit.projectId, hit.meetingId, () => {
      const opening = this.ws.open(hit.projectId, 'reunioes');
      const stayed = stillLast();
      // Quem clicou noutro lugar enquanto o projeto era lido não é levado ao trecho.
      void opening.then(() => stayed() && this.nav.open(hit.projectId, hit.meetingId, hit.start, hit.text));
    });
  }

  protected setSpeaker(value: string): void {
    this.speaker.set(value);
    this.index.set(0);
  }

  protected setFrom(value: string): void {
    this.from.set(value);
    this.index.set(0);
  }

  protected setTo(value: string): void {
    this.to.set(value);
    this.index.set(0);
  }

  protected setQuery(value: string): void {
    this.query.set(value);
    this.index.set(0);
  }

  protected remember(event: FocusEvent): void {
    const from = event.relatedTarget as HTMLElement | null;
    if (from && !from.closest('.paleta')) this.returnTo ??= from;
  }

  protected close(): void {
    this.ws.paletteOpen.set(false);
    this.query.set('');
    this.speaker.set('');
    this.from.set('');
    this.to.set('');
    this.index.set(0);
    if (this.returnTo?.isConnected) this.returnTo.focus({ preventScroll: true });
    this.returnTo = null;
  }

  protected choose(entry: Entry): void {
    this.close();
    entry.run();
  }

  /** Só o teclado rola a lista: com o mouse, o item já está à vista. */
  private move(index: number): void {
    this.index.set(index);
    this.options()[index]?.nativeElement.scrollIntoView({ block: 'nearest' });
  }

  protected onKey(event: KeyboardEvent): void {
    if (event.ctrlKey && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      if (this.ws.paletteOpen()) this.close();
      else this.ws.paletteOpen.set(true);
      return;
    }
    if (!this.ws.paletteOpen()) return;
    // Nos filtros as setas e o Enter são do próprio campo.
    if (event.key !== 'Escape' && (event.target as HTMLElement | null)?.closest?.('.filtros')) return;
    const count = this.results().length;
    if (event.key === 'Escape') this.close();
    else if (event.key === 'ArrowDown' && count) this.move((this.index() + 1) % count);
    else if (event.key === 'ArrowUp' && count) this.move((this.index() - 1 + count) % count);
    else if (event.key === 'Enter') {
      const entry = this.results()[this.index()];
      if (entry) this.choose(entry);
    } else return;
    event.preventDefault();
  }
}
