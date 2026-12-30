import { Component, computed, effect, ElementRef, inject, input, signal, untracked, viewChild } from '@angular/core';
import type { IssueAction, IssueExportPlan, IssueExportResult, IssueExportStart } from '../../../shared/contracts';
import { LINTEL_API } from '../core/api';
import { formatDate } from '../core/format';
import { icons } from '../core/icons';
import { Workspace } from '../core/workspace';

const ACTION: Record<IssueAction, string> = { criar: 'nova', atualizar: 'muda', igual: 'em dia', fechada: 'fechada, não muda' };

/** O roadmap aprovado para as issues do time: escolher o repositório, ver a lista e confirmar (ADR-0038). */
@Component({
  selector: 'app-issues-panel',
  template: `
    @if (asked() && start(); as s) {
      <details #box class="dobra" data-testid="issues">
        <summary>
          <span class="titulo">Enviar para o GitHub Issues</span>
          <svg class="icon seta" viewBox="0 0 24 24"><path [attr.d]="icons.chevronDown" /></svg>
        </summary>
        @if (s.approved; as approved) {
          <p class="fraco">
            Cada fase vira uma issue, com as tarefas dentro dela. Vai a versão aprovada por {{ approved.by }}, {{ formatDate(approved.date) }}. As falas das reuniões não vão.
          </p>
          <form class="linha" (submit)="$event.preventDefault(); compare()">
            <input
              class="input"
              data-testid="issues-repo"
              aria-label="Repositório do GitHub"
              placeholder="dono/repositorio"
              spellcheck="false"
              [value]="repository()"
              [disabled]="!!busy()"
              (input)="edit($any($event.target).value)"
            />
            <button class="btn" data-testid="issues-plan" [disabled]="!!busy() || !repository().trim()">{{ busy() === 'lista' ? 'Lendo…' : 'Ver a lista' }}</button>
          </form>

          @if (result(); as r) {
            <p class="fraco" data-testid="issues-done">
              {{ r.created === 1 ? '1 issue criada' : r.created + ' issues criadas' }}, {{ r.updated === 1 ? '1 atualizada' : r.updated + ' atualizadas' }}.
              <a [href]="r.url" target="_blank" rel="noopener">Abrir no GitHub</a>
            </p>
          }
          @if (plan(); as p) {
            <ul class="lista" data-testid="issues-list">
              @for (item of p.items; track item.key) {
                <li [class.tarefa]="item.task" data-testid="issue-item" [attr.data-action]="item.action">
                  @if (item.url) {
                    <a class="nome" [href]="item.url" target="_blank" rel="noopener">{{ item.title }}</a>
                  } @else {
                    <span class="nome">{{ item.title }}</span>
                  }
                  <span class="caption">{{ action[item.action] }}</span>
                </li>
              }
            </ul>
            @if (p.gone.length) {
              <p class="fraco">Saíram do roadmap e continuam abertas. O Lintel não fecha issue, decida no GitHub:</p>
              <ul class="lista" data-testid="issues-gone">
                @for (item of p.gone; track item.key) {
                  <li><a class="nome" [href]="item.url" target="_blank" rel="noopener">{{ item.title }}</a></li>
                }
              </ul>
            }
            <div class="linha pe">
              @if (total()) {
                @if (p.repository.public) {
                  <p class="aviso" data-testid="issues-public">{{ p.repository.name }} é público: qualquer pessoa vai ler os requisitos e as decisões deste projeto.</p>
                } @else {
                  <p class="fraco">{{ p.repository.name }} é privado. Quem tem acesso a ele vai ler os requisitos.</p>
                }
                <button class="btn btn-primary" data-testid="issues-send" [disabled]="!!busy()" (click)="send(p)">{{ busy() === 'envio' ? 'Enviando…' : label() }}</button>
              } @else {
                <p class="fraco" data-testid="issues-same">Tudo em dia em {{ p.repository.name }}.</p>
              }
            </div>
          }
        } @else {
          <p class="fraco" data-testid="issues-blocked">Aprove o roadmap primeiro. Só a versão aprovada vai para o time.</p>
        }
      </details>
    }
  `,
  styles: `
    :host {
      display: block;
    }
    :host:empty {
      display: none;
    }
    .dobra > .fraco {
      padding-bottom: var(--space-2);
    }
    p {
      margin: 0;
      font: var(--font-ui);
    }
    .fraco {
      color: var(--text-muted);
    }
    .aviso {
      color: var(--warning);
    }
    a {
      color: inherit;
    }
    .linha {
      display: flex;
      align-items: center;
      gap: var(--space-3);
      margin: var(--space-3) 0;
    }
    .linha .btn {
      flex: none;
    }
    .pe {
      padding-top: var(--space-1);
    }
    .pe p {
      flex: 1;
    }
    .lista {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .lista li {
      display: flex;
      align-items: baseline;
      gap: var(--space-3);
      padding: 6px 0;
      border-top: 1px solid var(--hair);
      font: 500 13px/20px var(--font-sans);
    }
    .lista .tarefa {
      padding-left: var(--space-4);
      font-weight: 400;
    }
    .nome {
      flex: 1;
      min-width: 0;
      overflow-wrap: anywhere;
      text-decoration: none;
    }
    a.nome:hover {
      text-decoration: underline;
    }
    .lista .caption {
      flex: none;
    }
  `,
})
export class IssuesPanel {
  private readonly api = inject(LINTEL_API);
  private readonly ws = inject(Workspace);
  protected readonly icons = icons;
  protected readonly formatDate = formatDate;
  protected readonly action = ACTION;

  readonly projectId = input.required<string>();
  /** Muda quando os arquivos ou a aprovação da etapa podem ter mudado. */
  readonly revision = input<unknown>(0);
  /** Pedidos do menu "Entregar": sem nenhum, o painel não aparece. */
  readonly asked = input(0);
  private readonly box = viewChild<ElementRef<HTMLDetailsElement>>('box');

  protected readonly start = signal<IssueExportStart | null>(null);
  protected readonly repository = signal('');
  protected readonly plan = signal<IssueExportPlan | null>(null);
  protected readonly result = signal<IssueExportResult | null>(null);
  protected readonly busy = signal<'' | 'lista' | 'envio'>('');

  private readonly create = computed(() => this.count('criar'));
  private readonly update = computed(() => this.count('atualizar'));
  protected readonly total = computed(() => this.create() + this.update());
  protected readonly label = computed(() =>
    [this.create() ? `Criar ${this.create()}` : '', this.update() ? `atualizar ${this.update()}` : '']
      .filter(Boolean)
      .join(' e ')
      .replace(/^a/, 'A')
      .concat((this.update() || this.create()) === 1 ? ' issue' : ' issues'),
  );

  constructor() {
    effect(() => {
      const box = this.box()?.nativeElement;
      if (!box || !this.asked()) return;
      box.open = true;
      box.querySelector('summary')?.focus();
    });
    effect(() => {
      this.projectId();
      untracked(() => {
        this.start.set(null);
        this.busy.set('');
        this.edit('');
      });
    });
    effect(() => {
      const id = this.projectId();
      this.revision();
      untracked(() => {
        // A lista era de outra versão.
        this.plan.set(null);
        this.load(id);
      });
    });
    effect(() => {
      // A leitura pode ter falhado antes do pedido: sem isto, o clique no menu não mostraria nada.
      if (this.asked() && !untracked(this.start)) untracked(() => this.load(this.projectId()));
    });
  }

  private load(id: string): void {
    void this.ws.run(async () => {
      const start = await this.api.artifacts.startIssueExport(id);
      if (id !== this.projectId()) return;
      this.start.set(start);
      if (!this.repository()) this.repository.set(start.repository ?? '');
    });
  }

  /** Mudar o repositório joga fora a lista: ela era do outro. */
  protected edit(value: string): void {
    this.repository.set(value);
    this.plan.set(null);
    this.result.set(null);
  }

  protected async compare(): Promise<void> {
    if (this.busy()) return;
    this.result.set(null);
    await this.during('lista', async (current) => {
      const plan = await this.api.artifacts.planIssueExport(this.projectId(), this.repository());
      if (current()) this.plan.set(plan);
    });
  }

  protected async send(plan: IssueExportPlan): Promise<void> {
    await this.during('envio', async (current) => {
      // Se falhar no meio, a lista antiga não vale mais.
      this.plan.set(null);
      const result = await this.api.artifacts.exportIssues(this.projectId(), plan.repository.name, plan.version);
      if (current()) this.result.set(result);
    });
  }

  private async during(what: 'lista' | 'envio', work: (current: () => boolean) => Promise<void>): Promise<void> {
    const id = this.projectId();
    const current = () => id === this.projectId();
    this.busy.set(what);
    await this.ws.run(() => work(current));
    if (current()) this.busy.set('');
  }

  private count(action: IssueAction): number {
    return this.plan()?.items.filter((i) => i.action === action).length ?? 0;
  }
}
