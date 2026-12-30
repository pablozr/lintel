import { Component, computed, effect, type ElementRef, inject, input, signal, untracked, viewChild } from '@angular/core';
import type { CurrentStateView } from '../../../shared/contracts';
import { parseMarkdown } from '../../../shared/markdown';
import { LINTEL_API } from '../core/api';
import { errorMessage, formatDate } from '../core/format';
import { icons } from '../core/icons';
import { MarkdownView } from '../project/markdown-view';
import { DiagramView } from './diagram-view';

/** O sistema como ele é hoje, lido do repositório ligado, com o portão próprio dele (ADR-0049). */
@Component({
  selector: 'app-current-state',
  imports: [DiagramView, MarkdownView],
  template: `
    @if (view(); as v) {
      @if (v.linked) {
        <section data-testid="current-state" aria-label="Estado atual">
          <h3 class="titulo">Estado atual</h3>
          <div class="portao" [class.feito]="v.approval?.upToDate" [class.velho]="v.approval && !v.approval.upToDate">
            @if (approving()) {
              <input
                class="input"
                data-testid="current-state-approver"
                placeholder="Quem aprovou? Enter confirma"
                aria-label="Quem aprovou o estado atual"
                [disabled]="busy()"
                (keydown.enter)="approve(approver.value)"
                (keydown.escape)="approving.set(false)"
                #approver
              />
              <button class="btn btn-ghost" (click)="approving.set(false)">Cancelar</button>
              <button class="btn" [class.btn-primary]="primary()" [disabled]="busy()" (click)="approve(approver.value)">Aprovar</button>
            } @else if (v.approval?.upToDate) {
              <svg class="icon" viewBox="0 0 24 24"><path [attr.d]="icons.check" /></svg>
              <span data-testid="current-state-status">Estado atual aprovado por {{ v.approval!.by }}, {{ formatDate(v.approval!.date) }} (v{{ v.approval!.version }})</span>
            } @else if (!v.generated) {
              <span data-testid="current-state-status">Peça /estado-atual na conversa: o arquiteto só roda depois do estado atual aprovado.</span>
            } @else {
              <svg class="icon" viewBox="0 0 24 24"><path [attr.d]="icons.alert" /></svg>
              <span data-testid="current-state-status">{{ status() }}</span>
              <button class="btn" [class.btn-primary]="primary()" data-testid="current-state-approve" [disabled]="busy() || !!v.problems.length" (click)="approving.set(true)">
                Aprovar estado atual
              </button>
            }
          </div>
          @if (error(); as message) {
            <p class="erro" role="alert">{{ message }}</p>
          }
          @if (v.problems.length) {
            <ul class="problemas" data-testid="current-state-problems">
              @for (problem of v.problems; track problem) {
                <li>{{ problem }}</li>
              }
            </ul>
          }
          @if (v.generated) {
            <details [open]="!v.approval?.upToDate">
              <summary>Diagrama e resumo do sistema atual</summary>
              @if (v.diagram; as diagram) {
                <app-diagram-view [diagram]="diagram" />
              }
              @if (blocks().length) {
                <app-markdown-view [blocks]="blocks()" />
              }
            </details>
          }
        </section>
      }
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
    .portao {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      min-height: 48px;
      padding: var(--space-2) var(--space-2) var(--space-2) 14px;
      border-radius: var(--radius-lg);
      background: var(--hover);
      font: var(--font-ui);
      color: var(--text-muted);
    }
    .portao > span,
    .portao .input {
      flex: 1;
    }
    .portao .btn {
      flex: none;
    }
    .portao.feito {
      background: var(--accent-subtle);
      color: var(--accent-ink);
    }
    .portao.velho {
      color: var(--warning);
    }
    .problemas {
      margin: var(--space-2) 0;
      color: var(--warning);
      font: var(--font-caption);
    }
    summary {
      min-height: 32px;
      line-height: 32px;
      cursor: pointer;
      font: var(--font-caption);
      color: var(--text-muted);
    }
  `,
})
export class CurrentStatePanel {
  private readonly api = inject(LINTEL_API);
  protected readonly icons = icons;
  protected readonly formatDate = formatDate;

  readonly projectId = input.required<string>();
  /** Muda quando o disco pode ter mudado (uma execução terminou, a ligação mudou). */
  readonly revision = input<unknown>(0);
  /** O único botão principal da tela é este só enquanto não há documento de arquitetura para aprovar. */
  readonly primary = input(false);

  protected readonly view = signal<CurrentStateView | null>(null);
  protected readonly approving = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly blocks = computed(() => parseMarkdown(this.view()?.summary ?? ''));
  protected readonly status = computed(() => {
    const view = this.view();
    if (view?.problems.length) return 'Corrija os pontos abaixo antes de aprovar.';
    if (view?.approval) return `O estado atual mudou depois da aprovação de ${view.approval.by}. Confira e aprove de novo.`;
    return 'Confira o diagrama com quem conhece o código e aprove.';
  });
  private readonly approver = viewChild<ElementRef<HTMLInputElement>>('approver');

  constructor() {
    effect(() => this.approver()?.nativeElement.focus());
    effect(() => {
      this.projectId();
      untracked(() => {
        this.view.set(null);
        this.approving.set(false);
        this.error.set(null);
      });
    });
    effect(() => {
      const id = this.projectId();
      this.revision();
      untracked(() => void this.run(() => this.api.code.state(id)));
    });
  }

  protected async approve(by: string): Promise<void> {
    if (!by.trim()) return;
    const id = this.projectId();
    this.busy.set(true);
    if (await this.run(() => this.api.code.approve(id, by))) this.approving.set(false);
    this.busy.set(false);
  }

  private async run(action: () => Promise<CurrentStateView>): Promise<boolean> {
    const id = this.projectId();
    this.error.set(null);
    try {
      const view = await action();
      if (id === this.projectId()) this.view.set(view);
      return true;
    } catch (error) {
      if (id === this.projectId()) this.error.set(errorMessage(error));
      return false;
    }
  }
}
