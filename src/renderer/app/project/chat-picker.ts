import { Component, computed, ElementRef, HostListener, inject, input, output, signal, viewChild } from '@angular/core';
import { icons } from '../core/icons';

export interface PickerItem {
  id: string;
  label: string;
  /** Texto do title, para o que não cabe na linha. */
  title?: string;
}

/** Com mais itens que isso, o menu ganha um filtro. */
const FILTER_FROM = 8;

@Component({
  selector: 'app-chat-picker',
  template: `
    <button
      class="chip"
      [class.mono]="mono()"
      [attr.data-testid]="testid()"
      [attr.aria-label]="label()"
      aria-haspopup="listbox"
      [attr.aria-expanded]="open()"
      (click)="toggle()"
    >
      <span class="texto">{{ current()?.label ?? '—' }}</span>
      <svg class="seta" viewBox="0 0 24 24"><path [attr.d]="icons.chevronDown" /></svg>
    </button>
    @if (open()) {
      <div class="menu" role="listbox" [attr.aria-label]="label()" (keydown)="onKey($event)">
        @if (items().length > filterFrom) {
          <input
            #filtro
            class="filtro"
            placeholder="Filtrar…"
            [value]="query()"
            (input)="query.set($any($event.target).value)"
          />
        }
        <div class="itens">
          @for (item of visible(); track item.id) {
            <button
              class="item"
              role="option"
              [class.mono]="mono()"
              [attr.aria-selected]="item.id === value()"
              [attr.data-testid]="testid() + '-' + item.id"
              [title]="item.title ?? ''"
              (click)="pick(item.id)"
            >
              <span class="nome">{{ item.label }}</span>
              @if (item.id === value()) {
                <svg class="marcado" viewBox="0 0 24 24"><path [attr.d]="icons.check" /></svg>
              }
            </button>
          } @empty {
            <p class="nada">Nada com "{{ query() }}".</p>
          }
        </div>
      </div>
    }
  `,
  styles: `
    :host {
      position: relative;
      display: inline-flex;
      min-width: 0;
    }
    .chip {
      display: inline-flex;
      min-width: 0;
      align-items: center;
      gap: 6px;
      height: 28px;
      padding: 0 6px 0 var(--space-2);
      border: 0;
      border-radius: var(--radius-md);
      background: transparent;
      color: var(--text-muted);
      font: var(--font-ui);
      cursor: pointer;
      transition: transform 60ms var(--motion-easing);
    }
    .chip:active {
      transform: scale(0.97);
    }
    .chip:hover,
    .chip[aria-expanded='true'] {
      color: var(--text);
      background: var(--hover);
    }
    .mono {
      font-family: var(--font-mono);
    }
    .texto {
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .seta {
      flex: none;
      width: 12px;
      height: 12px;
      fill: none;
      stroke: currentColor;
      stroke-width: 1.5;
      opacity: 0.7;
    }
    .menu {
      animation: surgir 140ms var(--motion-easing);
      position: absolute;
      bottom: calc(100% + 6px);
      left: 0;
      z-index: 20;
      min-width: 200px;
      max-width: 280px;
      padding: 4px;
      border: 1px solid var(--border);
      border-radius: 10px;
      background: var(--raised);
      box-shadow: var(--shadow-float);
    }
    .filtro {
      width: 100%;
      height: 28px;
      margin-bottom: 4px;
      padding: 0 var(--space-2);
      border: 0;
      border-bottom: 1px solid var(--hair);
      background: transparent;
      outline: none;
      font: var(--font-caption);
    }
    .itens {
      max-height: 260px;
      overflow-y: auto;
    }
    .item {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      width: 100%;
      height: 30px;
      padding: 0 var(--space-2);
      border: 0;
      border-radius: 6px;
      background: transparent;
      color: var(--text);
      font: 500 13px/18px var(--font-sans);
      text-align: left;
      cursor: pointer;
    }
    .item.mono {
      font: 400 12px/16px var(--font-mono);
    }
    .item:hover,
    .item:focus-visible {
      --text-subtle: var(--text-muted);
      background: var(--hover);
      outline: none;
    }
    .nome {
      flex: 1;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .marcado {
      width: 14px;
      height: 14px;
      flex: none;
      fill: none;
      stroke: var(--accent);
      stroke-width: 2;
    }
    .nada {
      margin: 0;
      padding: var(--space-2);
      font: var(--font-caption);
      color: var(--text-subtle);
    }
  `,
})
export class ChatPicker {
  readonly items = input.required<PickerItem[]>();
  readonly value = input.required<string>();
  readonly label = input.required<string>();
  readonly testid = input.required<string>();
  readonly mono = input(false);
  readonly picked = output<string>();

  protected readonly icons = icons;
  protected readonly filterFrom = FILTER_FROM;
  protected readonly open = signal(false);
  protected readonly query = signal('');
  private readonly filtro = viewChild<ElementRef<HTMLInputElement>>('filtro');
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  protected readonly current = computed(() => this.items().find((i) => i.id === this.value()));
  protected readonly visible = computed(() => {
    const q = this.query().trim().toLowerCase();
    return q ? this.items().filter((i) => i.label.toLowerCase().includes(q)) : this.items();
  });

  protected toggle(): void {
    this.open.set(!this.open());
    this.query.set('');
    if (this.open()) requestAnimationFrame(() => this.filtro()?.nativeElement.focus());
  }

  protected pick(id: string): void {
    this.open.set(false);
    if (id !== this.value()) this.picked.emit(id);
  }

  protected onKey(event: KeyboardEvent): void {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    const options = [...(event.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('.item')];
    const at = options.indexOf(document.activeElement as HTMLElement);
    const next = event.key === 'ArrowDown' ? Math.min(at + 1, options.length - 1) : Math.max(at - 1, 0);
    options[next]?.focus();
  }

  @HostListener('document:keydown.escape')
  protected close(): void {
    this.open.set(false);
  }

  @HostListener('document:pointerdown', ['$event'])
  protected outside(event: PointerEvent): void {
    if (this.open() && !(event.target instanceof Node && this.host.contains(event.target))) this.open.set(false);
  }
}
