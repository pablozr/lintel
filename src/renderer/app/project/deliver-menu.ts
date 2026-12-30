import { Component, effect, ElementRef, inject, input, output, type OutputEmitterRef, signal, viewChild, viewChildren } from '@angular/core';
import { icons } from '../core/icons';

/** "Entregar": o que sai do app com o roadmap, num menu da barra da etapa. */
@Component({
  selector: 'app-deliver-menu',
  host: { '(document:pointerdown)': 'dismiss($event)', '(focusout)': 'leave($event)', '(keydown)': 'keys($event)' },
  template: `
    <!-- aria-disabled, e não disabled: o foco volta para cá enquanto o pacote é montado. -->
    <button
      #trigger
      type="button"
      class="btn"
      [class.btn-primary]="primary()"
      [class.btn-ghost]="!primary()"
      data-testid="deliver"
      aria-haspopup="menu"
      [attr.aria-expanded]="open()"
      [attr.aria-disabled]="busy()"
      (click)="toggle()"
    >
      {{ busy() ? 'Montando…' : 'Entregar' }}
      <svg viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="icons.chevronDown" /></svg>
    </button>
    @if (open()) {
      <div class="menu" role="menu" aria-label="Entregar">
        <button #item type="button" role="menuitem" data-testid="export-pdf" (click)="choose(pdf)">
          <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="icons.file" /></svg>
          <span><b>PDF</b><small>{{ pdfNote() }}</small></span>
        </button>
        <button #item type="button" role="menuitem" data-testid="export-package" (click)="choose(devPackage)">
          <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="icons.folder" /></svg>
          <span><b>Pacote para os devs</b><small>Tarefas, decisões e contexto num zip</small></span>
        </button>
        <button #item type="button" role="menuitem" data-testid="deliver-issues" (click)="choose(issues)">
          <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="icons.external" /></svg>
          <span><b>Issues no GitHub</b><small>Uma por fase e uma por tarefa</small></span>
        </button>
      </div>
    }
  `,
  styles: `
    :host {
      position: relative;
    }
    .menu {
      top: 36px;
      right: 0;
      width: 280px;
    }
    .menu button {
      align-items: flex-start;
      gap: 10px;
      height: auto;
      margin: 0;
      padding: 6px var(--space-2);
    }
    .menu button:focus-visible {
      outline-offset: -2px;
    }
    .menu .icon {
      margin-top: 2px;
    }
    b,
    small {
      display: block;
    }
    b {
      font-weight: 500;
    }
    small {
      font: var(--font-caption);
      color: var(--text-muted);
    }
  `,
})
export class DeliverMenu {
  /** Em destaque quando o roadmap está aprovado: aí entregar é o próximo passo. */
  readonly primary = input(false);
  readonly busy = input(false);
  readonly pdfNote = input('');
  readonly pdf = output<void>();
  readonly devPackage = output<void>();
  readonly issues = output<void>();

  protected readonly icons = icons;
  protected readonly open = signal(false);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly trigger = viewChild<ElementRef<HTMLButtonElement>>('trigger');
  private readonly items = viewChildren<ElementRef<HTMLButtonElement>>('item');

  constructor() {
    effect(() => this.items()[0]?.nativeElement.focus());
  }

  protected toggle(): void {
    if (!this.busy()) this.open.set(!this.open());
  }

  protected choose(action: OutputEmitterRef<void>): void {
    this.close();
    action.emit();
  }

  protected keys(event: KeyboardEvent): void {
    if (!this.open()) return;
    if (event.key === 'Escape') {
      event.stopPropagation();
      event.preventDefault();
      this.close();
      return;
    }
    const items = this.items().map((item) => item.nativeElement);
    const at = items.indexOf(event.target as HTMLButtonElement);
    const to = { ArrowDown: at + 1, ArrowUp: Math.max(at, 0) - 1, Home: 0, End: items.length - 1 }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    items.at(to % (items.length || 1))?.focus();
  }

  protected dismiss(event: Event): void {
    if (!this.host.nativeElement.contains(event.target as Node)) this.open.set(false);
  }

  /** Sair pelo Tab também fecha. */
  protected leave(event: FocusEvent): void {
    const next = event.relatedTarget as Node | null;
    if (next && !this.host.nativeElement.contains(next)) this.open.set(false);
  }

  private close(): void {
    this.open.set(false);
    this.trigger()?.nativeElement.focus();
  }
}
