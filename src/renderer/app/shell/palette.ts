import { Component, computed, effect, type ElementRef, inject, signal, viewChild, viewChildren } from '@angular/core';
import { icons } from '../core/icons';
import { Workspace } from '../core/workspace';

interface Entry {
  group: string;
  label: string;
  hint: string;
  icon: keyof typeof icons;
  run: () => void;
}

/** Ignora acento e caixa na busca. */
function fold(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

/** Paleta Ctrl+K: projetos, etapas do projeto aberto e as ações do app. */
@Component({
  selector: 'app-palette',
  host: { '(document:keydown)': 'onKey($event)' },
  template: `
    @if (ws.paletteOpen()) {
      <div class="fundo" (pointerdown)="close()"></div>
      <div class="paleta" role="dialog" aria-label="Buscar" data-testid="palette">
        <div class="campo">
          <svg class="icon" viewBox="0 0 24 24"><path [attr.d]="icons.search" /></svg>
          <input
            #field
            placeholder="Buscar projeto, etapa ou ação"
            aria-label="Buscar"
            [value]="query()"
            (input)="setQuery($any($event.target).value)"
          />
          <kbd>Esc</kbd>
        </div>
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
              <svg class="icon" viewBox="0 0 24 24"><path [attr.d]="icons[entry.icon]" /></svg>
              <span class="rotulo">{{ entry.label }}</span>
              <span class="dica">{{ entry.hint }}</span>
            </li>
          } @empty {
            <li class="nada caption">Nada encontrado.</li>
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
      height: 48px;
      padding: 0 var(--space-4);
      border-bottom: 1px solid var(--hair);
      color: var(--text-subtle);
    }
    .campo input {
      flex: 1;
      border: 0;
      outline: 0;
      background: transparent;
      font: var(--font-body);
      color: var(--text);
    }
    .campo input::placeholder {
      color: var(--text-subtle);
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
      padding: 10px var(--space-2) var(--space-1);
      font: 500 11px/14px var(--font-sans);
      letter-spacing: 0.02em;
      color: var(--text-subtle);
    }
    [role='option'] {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      height: 34px;
      padding: 0 var(--space-2);
      border-radius: 7px;
      font: var(--font-ui);
      color: var(--text-muted);
      cursor: pointer;
    }
    [role='option'].ativo {
      --text-subtle: var(--text-muted);
      background: var(--hover);
      color: var(--text);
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

  protected readonly results = computed(() => {
    const query = fold(this.query().trim());
    return query ? this.entries().filter((e) => fold(`${e.label} ${e.hint}`).includes(query)) : this.entries();
  });

  constructor() {
    effect(() => this.field()?.nativeElement.focus());
  }

  protected setQuery(value: string): void {
    this.query.set(value);
    this.index.set(0);
  }

  protected close(): void {
    this.ws.paletteOpen.set(false);
    this.query.set('');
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
