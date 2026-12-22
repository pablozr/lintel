import { Component, computed, inject, input, output, signal } from '@angular/core';
import type { Architecture, ConstitutionRule } from '../../../shared/contracts';
import { LINTEL_API } from '../core/api';
import { icons } from '../core/icons';
import { Workspace } from '../core/workspace';

interface Draft {
  id: string;
  text: string;
  forbids: string;
}

/** A constituição do projeto: as regras que toda decisão do arquiteto tem de respeitar. */
@Component({
  selector: 'app-constitution-editor',
  template: `
    <header>
      <h3 class="titulo">Constituição</h3>
      @if (!draft()) {
        <button class="btn btn-ghost" data-testid="constitution-edit" (click)="edit()">{{ rules().length ? 'Editar' : 'Adicionar regra' }}</button>
      }
    </header>
    @if (draft(); as rows) {
      <div class="linhas">
        @for (row of rows; track $index; let i = $index) {
          <div class="linha">
            <input class="input" data-testid="constitution-text" aria-label="Regra" placeholder="Ex.: o banco é só Postgres" [value]="row.text" (input)="change(i, { text: $any($event.target).value })" />
            <input class="input" data-testid="constitution-forbids" aria-label="O que ela proíbe" placeholder="Proíbe: MySQL, MongoDB" [value]="row.forbids" (input)="change(i, { forbids: $any($event.target).value })" />
            <button class="btn btn-ghost icone" title="Tirar a regra" aria-label="Tirar a regra" (click)="remove(i)">
              <svg viewBox="0 0 24 24"><path [attr.d]="icons.x" /></svg>
            </button>
          </div>
        }
      </div>
      <div class="acoes">
        <button class="btn btn-ghost" (click)="add()">
          <svg viewBox="0 0 24 24"><path [attr.d]="icons.plus" /></svg>
          Outra regra
        </button>
        <span class="vao"></span>
        <button class="btn btn-ghost" (click)="draft.set(null)">Cancelar</button>
        <button class="btn" data-testid="constitution-save" [disabled]="busy()" (click)="save(rows)">Salvar regras</button>
      </div>
    } @else {
      @if (rules().length) {
        <ul>
          @for (rule of rules(); track rule.id) {
            <li data-testid="constitution-rule">
              <span class="mono id">{{ rule.id }}</span>
              <span>
                {{ rule.text }}
                @if (rule.forbids.length) {
                  <span class="proibe">Proíbe {{ rule.forbids.join(', ') }}</span>
                }
              </span>
            </li>
          }
        </ul>
      } @else {
        <p class="dica">Regras que valem para todas as decisões: stack obrigatória, hospedagem, orçamento, padrões da empresa.</p>
      }
      @for (s of suggestions(); track s.text) {
        <div class="sugestao" data-testid="constitution-suggestion">
          <span>
            {{ s.text }}
            <span class="proibe">Dito na reunião: {{ s.origin }}</span>
          </span>
          <button class="btn btn-ghost" [disabled]="busy()" (click)="accept(s)">Virar regra</button>
        </div>
      }
    }
  `,
  styles: `
    :host {
      display: block;
    }
    header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: var(--space-1);
    }
    .titulo {
      margin: 0;
      font: 600 15px/22px var(--font-sans);
    }
    .dica {
      margin: 0;
      font: var(--font-body);
      color: var(--text-muted);
    }
    ul {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    li,
    .sugestao {
      display: flex;
      gap: var(--space-3);
      padding: var(--space-2) 0;
      border-top: 1px solid var(--hair);
      font: var(--font-body);
    }
    li:first-child {
      border-top: 0;
    }
    .id {
      flex: none;
      line-height: 21px;
      color: var(--text-subtle);
    }
    .proibe {
      display: block;
      font: var(--font-caption);
      font-weight: 400;
      color: var(--text-subtle);
    }
    .sugestao {
      align-items: center;
      color: var(--text-muted);
    }
    .sugestao > span {
      flex: 1;
    }
    .linhas {
      display: flex;
      flex-direction: column;
      gap: var(--space-2);
      margin-top: var(--space-2);
    }
    .linha {
      display: grid;
      grid-template-columns: 3fr 2fr auto;
      align-items: center;
      gap: var(--space-2);
    }
    .acoes {
      display: flex;
      gap: var(--space-2);
      margin-top: var(--space-3);
    }
    .vao {
      flex: 1;
    }
  `,
})
export class ConstitutionEditor {
  private readonly api = inject(LINTEL_API);
  private readonly ws = inject(Workspace);
  protected readonly icons = icons;

  readonly projectId = input.required<string>();
  readonly rules = input.required<ConstitutionRule[]>();
  /** Restrições ditas nas reuniões que o arquiteto propôs. */
  readonly suggestions = input<Architecture['suggestions']>([]);
  readonly saved = output<void>();

  protected readonly draft = signal<Draft[] | null>(null);
  protected readonly busy = signal(false);
  private readonly rows = computed(() => this.rules().map((r) => ({ id: r.id, text: r.text, forbids: r.forbids.join(', ') })));

  protected edit(): void {
    this.draft.set(this.rows().length ? this.rows() : [blank()]);
  }

  protected add(): void {
    this.draft.update((rows) => [...(rows ?? []), blank()]);
  }

  protected change(index: number, patch: Partial<Draft>): void {
    this.draft.update((rows) => rows && rows.map((r, i) => (i === index ? { ...r, ...patch } : r)));
  }

  protected remove(index: number): void {
    this.draft.update((rows) => rows && rows.filter((_, i) => i !== index));
  }

  protected save(rows: Draft[]): Promise<void> {
    return this.store(
      rows
        .filter((r) => r.text.trim())
        .map((r) => ({
          id: r.id,
          text: r.text.trim(),
          forbids: r.forbids.split(',').flatMap((f) => f.trim() || []),
        })),
    );
  }

  protected accept(s: Architecture['suggestions'][number]): Promise<void> {
    return this.store([...this.rules(), { id: '', text: s.text, forbids: s.forbids }]);
  }

  private async store(rules: ConstitutionRule[]): Promise<void> {
    this.busy.set(true);
    await this.ws.run(async () => {
      await this.api.artifacts.saveConstitution(this.projectId(), rules);
      this.draft.set(null);
      this.saved.emit();
    });
    this.busy.set(false);
  }
}

function blank(): Draft {
  return { id: '', text: '', forbids: '' };
}
