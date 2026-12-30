import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import type { DiagramChange, DiagramChanges } from '../../../shared/contracts';
import { LINTEL_API } from '../core/api';
import { icons } from '../core/icons';

const KINDS: { id: DiagramChange; label: string; icon: string }[] = [
  { id: 'entra', label: 'Entra', icon: icons.plus },
  { id: 'sai', label: 'Sai', icon: icons.minus },
  { id: 'muda', label: 'Muda', icon: icons.pencil },
  { id: 'fica', label: 'Fica', icon: icons.check },
];

interface Item {
  key: string;
  name: string;
  details: string;
}

/** O que a proposta muda no estado atual, calculado sem IA pelos ids dos dois diagramas (ADR-0049). */
@Component({
  selector: 'app-code-changes',
  template: `
    @if (groups().length) {
      <section data-testid="code-changes" aria-label="O que muda no sistema atual">
        <h3 class="titulo">O que muda no sistema atual</h3>
        @for (group of groups(); track group.id) {
          <details [open]="group.id !== 'fica'" [attr.data-testid]="'code-changes-' + group.id">
            <summary>
              <svg class="icon" viewBox="0 0 24 24"><path [attr.d]="group.icon" /></svg>
              {{ group.label }} ({{ group.items.length }})
            </summary>
            <ul>
              @for (item of group.items; track item.key) {
                <li>{{ item.name }}@if (item.details) {<span>{{ item.details }}</span>}</li>
              }
            </ul>
          </details>
        }
      </section>
    }
  `,
  styles: `
    :host:empty {
      display: none;
    }
    .titulo {
      margin: 0 0 var(--space-2);
      font: 600 15px/28px var(--font-sans);
    }
    summary {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      min-height: 28px;
      cursor: pointer;
      font: var(--font-ui);
    }
    ul {
      margin: 0 0 var(--space-2);
      padding-left: var(--space-6);
      font: var(--font-body);
    }
    li span {
      display: block;
      font: var(--font-caption);
      color: var(--text-muted);
    }
  `,
})
export class CodeChanges {
  private readonly api = inject(LINTEL_API);

  readonly projectId = input.required<string>();
  /** Muda quando a arquitetura é relida. */
  readonly revision = input<unknown>(0);

  private readonly changes = signal<DiagramChanges | null>(null);
  protected readonly groups = computed(() => {
    const changes = this.changes();
    if (!changes) return [];
    const names = new Map(changes.nodes.map((n) => [n.id, n.label]));
    return KINDS.map((kind) => {
      const nodes: Item[] = changes.nodes
        .filter((n) => n.change === kind.id)
        .map((n) => ({ key: n.id, name: n.label, details: n.details.join('; ') }));
      const edges: Item[] = changes.edges
        .filter((e) => e.change === kind.id)
        .map((e) => ({
          key: `${e.from}>${e.to}>${e.label}`,
          name: `Seta ${names.get(e.from) ?? e.from} → ${names.get(e.to) ?? e.to}${e.label ? `: ${e.label}` : ''}`,
          details: e.details.join('; '),
        }));
      return { ...kind, items: [...nodes, ...edges] };
    }).filter((group) => group.items.length);
  });

  constructor() {
    effect(() => {
      const id = this.projectId();
      this.revision();
      untracked(() => {
        // Sem a leitura, o quadro some: a proposta continua na tela e o erro aparece no estado atual.
        void this.api.code.state(id).then(
          (view) => id === this.projectId() && this.changes.set(view.changes),
          () => this.changes.set(null),
        );
      });
    });
  }
}
