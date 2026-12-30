import { Component, computed, effect, type ElementRef, inject, signal, untracked, viewChild, viewChildren } from '@angular/core';
import type { ProjectSummary, SearchHit } from '../../../shared/contracts';
import { LINTEL_API } from '../core/api';
import { errorMessage, formatDate, progressLabel } from '../core/format';
import { icons } from '../core/icons';
import { Workspace } from '../core/workspace';
import { LineSearch } from '../meetings/line-search';
import { MeetingNav } from '../meetings/meeting-nav';
import { clock } from '../meetings/recorder';
import { StageRing } from './stage-ring';

interface Entry {
  group: string;
  label: string;
  hint: string;
  icon: keyof typeof icons;
  run: () => void;
  /** Uma fala achada: ocupa duas linhas. */
  hit?: SearchHit;
  /** Um projeto: mostra o anel e a etapa, como na sidebar. */
  project?: ProjectSummary;
}

/** Ignora acento e caixa na busca. */
function fold(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

/** Paleta Ctrl+K: projetos, etapas do projeto aberto, as ações do app e as falas das reuniões. */
@Component({
  selector: 'app-palette',
  imports: [StageRing],
  host: { '(document:keydown)': 'onKey($event)' },
  template: `
    @if (ws.paletteOpen()) {
      <div class="fundo" (pointerdown)="close()"></div>
      <div class="paleta" role="dialog" aria-label="Buscar" data-testid="palette">
        <div class="campo">
          <svg class="icon" viewBox="0 0 24 24"><path [attr.d]="icons.search" /></svg>
          <input
            #field
            placeholder="Buscar projeto, etapa, ação ou fala"
            aria-label="Buscar"
            [value]="query()"
            (input)="setQuery($any($event.target).value)"
          />
          <kbd>Esc</kbd>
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
        <ul class="resultados" role="listbox">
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
              @if (entry.project; as project) {
                <app-stage-ring [project]="project" />
              } @else {
                <svg class="icon" viewBox="0 0 24 24"><path [attr.d]="icons[entry.icon]" /></svg>
              }
              @if (entry.hit; as hit) {
                <span class="fala" data-testid="search-hit">
                  <span class="quem">
                    <span class="onde">{{ hit.speaker }} · {{ hit.projectName }}{{ hit.archived ? ' (arquivado)' : '' }} · {{ date(hit.startedAt) }}</span>
                    <time>{{ clock(hit.start) }}</time>
                  </span>
                  <span class="trecho">{{ hit.excerpt }}</span>
                </span>
              } @else {
                <span class="rotulo">{{ entry.label }}</span>
                <span class="dica">{{ entry.hint || (entry.project ? progress(entry.project) : '') }}</span>
              }
            </li>
          } @empty {
            <li class="nada caption" role="presentation">{{ searching() ? 'Buscando nas falas…' : 'Nada encontrado.' }}</li>
          }
          @if (search.result().more) {
            <li class="nada caption" role="presentation">Só as 50 falas das reuniões mais recentes. Refine a busca.</li>
          }
        </ul>
        <div class="atalhos" aria-hidden="true">
          <span><kbd>↑</kbd><kbd>↓</kbd> navegar</span>
          <span><kbd>↵</kbd> abrir</span>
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
      top: 88px;
      left: 50%;
      transform: translateX(-50%);
      width: min(560px, calc(100vw - 48px));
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
      padding: var(--space-1) var(--space-2) var(--space-2);
      list-style: none;
      max-height: min(424px, calc(100vh - 240px));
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
    .grupo {
      padding: 14px var(--space-3) var(--space-1);
      font: var(--font-caption);
      color: var(--text-subtle);
    }
    [role='option'] {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      height: 34px;
      padding: 0 var(--space-2);
      border-radius: var(--radius-md);
      font: var(--font-ui);
      color: var(--text-muted);
      cursor: pointer;
    }
    [role='option']:has(app-stage-ring) {
      height: 40px;
    }
    /* Ícone e anel dividem a mesma coluna: os nomes começam todos no mesmo ponto. */
    [role='option'] > .icon {
      margin: 0 6px;
    }
    [role='option'].ativo {
      --text-subtle: var(--text-muted);
      background: var(--hover);
      color: var(--text);
    }
    [role='option']:has(.fala) {
      height: auto;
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
    .trecho {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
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
      padding: var(--space-3) var(--space-2);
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
  protected readonly progress = progressLabel;
  protected readonly date = formatDate;
  private readonly filtering = computed(() => !!(this.speaker() || this.from() || this.to()));
  protected readonly searching = computed(() => this.search.pending() && (this.filtering() || !!this.query().trim()));
  private readonly field = viewChild<ElementRef<HTMLInputElement>>('field');
  private readonly options = viewChildren<ElementRef<HTMLLIElement>>('opcao');

  private readonly entries = computed<Entry[]>(() => {
    const open = this.ws.openProject();
    const stages: Entry[] = (open?.stages ?? []).map((stage) => ({
      group: `Etapas de ${open!.name}`,
      label: stage.label,
      hint: '',
      icon: 'file',
      run: () => void this.ws.open(open!.id, stage.id),
    }));
    const projects: Entry[] = this.ws.projects().map((project) => ({
      group: 'Projetos',
      label: project.name,
      hint: project.archived ? 'arquivado' : '',
      icon: 'folder',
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
    return [...stages, ...projects, ...actions];
  });

  /** Com filtro de fala ligado, a lista é só de falas. */
  protected readonly results = computed(() => {
    const query = fold(this.query().trim());
    const lines: Entry[] = this.search.result().hits.map((hit) => ({
      group: 'Falas',
      label: hit.excerpt,
      hint: '',
      icon: 'mic',
      hit,
      run: () => this.openLine(hit),
    }));
    if (this.filtering()) return lines;
    const entries = query ? this.entries().filter((e) => fold(`${e.label} ${e.hint}`).includes(query)) : this.entries();
    return [...entries, ...lines];
  });

  constructor() {
    effect(() => this.field()?.nativeElement.focus());
    // Abrir a paleta já pergunta: traz os falantes do filtro e põe o índice em dia.
    effect(() => {
      const open = this.ws.paletteOpen();
      const input = { text: this.query().trim(), speaker: this.speaker() || null, from: this.from() || null, to: this.to() || null };
      untracked(() => (open ? this.search.ask(input) : this.search.stop()));
    });
  }

  private openLine(hit: SearchHit): void {
    this.nav.open(hit.projectId, hit.meetingId, hit.start, hit.text);
    void this.ws.open(hit.projectId, 'reunioes');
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

  protected close(): void {
    this.ws.paletteOpen.set(false);
    this.query.set('');
    this.speaker.set('');
    this.from.set('');
    this.to.set('');
    this.index.set(0);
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
