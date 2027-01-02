import { Component, input, output } from '@angular/core';
import type { Architecture, DecisionHunch } from '../../../shared/contracts';
import type { Diagram } from '../../../shared/diagram';
import { icons } from '../core/icons';

/** A caixa escolhida no diagrama e o que a arquitetura diz dela. */
export interface ArchitectureItem {
  node: Diagram['nodes'][number];
  component: Architecture['components'][number] | null;
  chokepoints: Architecture['chokepoints'];
  decisions: Architecture['decisions'];
  /** O palpite privado de cada decisão, pelo id dela (ADR-0054). */
  hunches: ReadonlyMap<string, DecisionHunch>;
}

const SHARED_CSS = `
  p,
  ul {
    margin: 0;
    font: var(--font-body);
  }
  .ids {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-1);
    margin: var(--space-2) 0;
  }
  .id {
    padding: 1px 6px;
    border: 0;
    border-radius: var(--radius-sm);
    background: var(--hover);
    color: var(--text-muted);
    font: 400 12px/18px var(--font-mono);
    cursor: pointer;
  }
  .id:hover {
    background: var(--selected);
    color: var(--text);
  }
`;

@Component({
  selector: 'app-decision-list',
  template: `
    @for (d of decisions(); track d.id) {
      <details class="decisao" data-testid="decision" [open]="decisions().length === 1">
        <summary>
          <span class="mono codigo">{{ d.id }}</span>
          <span class="nome">{{ d.framing?.question ?? d.title }}</span>
          <svg class="icon seta" viewBox="0 0 24 24"><path [attr.d]="icons.chevronDown" /></svg>
        </summary>
        <div class="corpo">
          @if (d.framing; as f) {
            <ul class="opcoes" aria-label="Opções">
              @for (o of f.options; track o.option) {
                <li data-testid="decision-option">
                  <strong>{{ o.option }}</strong>
                  <h4>Ganha se</h4>
                  <p>{{ o.wins }}</p>
                  <h4>Perde se</h4>
                  <p>{{ o.loses }}</p>
                </li>
              }
            </ul>
            @if (hunches().get(d.id); as hunch) {
              <p class="palpite" data-testid="decision-hunch" title="Só você vê.">Seu palpite: {{ hunch.answer }}<small data-testid="decision-hunch-question">Você respondeu a: {{ hunch.question }}</small></p>
            }
            <h4>O arquiteto escolheu</h4>
            <p data-testid="decision-chosen"><strong>{{ f.chosen }}.</strong> {{ d.decision }}</p>
          } @else {
            <p>{{ d.decision }}</p>
          }
          <p class="motivo">{{ d.reason }}</p>
          @if (d.framing; as f) {
            <h4>Mudaria se</h4>
            <p data-testid="decision-changes">{{ f.changesIf }}</p>
          }
          <p class="ids">
            @for (id of d.requirements; track id) {
              <button class="id" [title]="textOf()(id)" (click)="requirement.emit(id)">{{ id }}</button>
            }
          </p>
          <h4>Descartado</h4>
          <ul>
            @for (a of d.alternatives; track a.option) {
              <li><strong>{{ a.option }}.</strong> {{ a.rejected }}</li>
            }
          </ul>
          @if (d.tradeoffs.length) {
            <h4>O que custa</h4>
            <ul>
              @for (t of d.tradeoffs; track t) {
                <li>{{ t }}</li>
              }
            </ul>
          }
          <h4>Fontes</h4>
          <ul>
            @for (s of d.sources; track s.url) {
              <li><a [href]="s.url" target="_blank" rel="noreferrer" [title]="s.url">{{ s.title }}</a></li>
            }
          </ul>
        </div>
      </details>
    } @empty {
      <p class="motivo">{{ empty() }}</p>
    }
  `,
  styles: [
    SHARED_CSS,
    `
    :host {
      display: block;
    }
    .decisao {
      border-top: 1px solid var(--hair);
    }
    summary {
      display: flex;
      align-items: center;
      gap: var(--space-3);
      min-height: 40px;
      list-style: none;
      font: 500 14px/20px var(--font-sans);
      cursor: pointer;
    }
    .codigo {
      flex: none;
      color: var(--text-subtle);
    }
    .nome {
      flex: 1;
      min-width: 0;
      padding: var(--space-2) 0;
      overflow-wrap: anywhere;
    }
    .seta {
      color: var(--text-subtle);
      transition: transform var(--motion-fast) var(--motion-easing);
    }
    [open] > summary .seta {
      transform: rotate(180deg);
    }
    .corpo {
      padding: 0 28px var(--space-4) 0;
      overflow-wrap: anywhere;
    }
    .motivo {
      margin-top: var(--space-2);
      color: var(--text-muted);
    }
    .palpite {
      color: var(--text-muted);
    }
    .palpite small {
      display: block;
      font: var(--font-caption);
      color: var(--text-subtle);
    }
    h4 {
      margin: var(--space-3) 0 2px;
      font: var(--font-caption);
      color: var(--text-subtle);
    }
    ul {
      padding-left: 18px;
    }
    .opcoes {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 200px), 1fr));
      gap: var(--space-3);
      margin-bottom: var(--space-4);
      padding: 0;
      list-style: none;
    }
    .opcoes li {
      padding: var(--space-3);
      border: 1px solid var(--hair);
      border-radius: var(--radius-md);
    }
    .opcoes h4 {
      margin-top: var(--space-2);
    }
    a {
      color: var(--accent-ink);
    }
  `,
  ],
})
export class DecisionList {
  protected readonly icons = icons;
  readonly decisions = input.required<Architecture['decisions']>();
  readonly textOf = input.required<(id: string) => string>();
  readonly hunches = input<ReadonlyMap<string, DecisionHunch>>(new Map());
  readonly empty = input('Nenhuma decisão registrada.');
  readonly requirement = output<string>();
}

/** Os detalhes do item escolhido, no painel da direita. */
@Component({
  selector: 'app-item-details',
  imports: [DecisionList],
  host: { 'data-testid': 'architecture-details' },
  template: `
    @if (item(); as it) {
      <header>
        <h3>{{ it.node.label }}</h3>
        <button class="btn btn-ghost icone" title="Fechar os detalhes (Esc)" aria-label="Fechar os detalhes" data-testid="item-close" (click)="closed.emit()">
          <svg viewBox="0 0 24 24"><path [attr.d]="icons.x" /></svg>
        </button>
      </header>
      @if (it.component; as c) {
        <p class="papel">{{ c.role }}</p>
        <p class="ids">
          @for (id of c.requirements; track id) {
            <button class="id" [title]="textOf()(id)" (click)="requirement.emit(id)">{{ id }}</button>
          }
        </p>
      }
      @for (point of it.chokepoints; track $index) {
        <div class="choke" data-testid="chokepoint">
          <svg class="icon" viewBox="0 0 24 24"><path [attr.d]="icons.alert" /></svg>
          <p>{{ point.risk }}<span>{{ point.mitigation }}</span></p>
        </div>
      }
      <app-decision-list [decisions]="it.decisions" [hunches]="it.hunches" [textOf]="textOf()" empty="Nenhuma decisão cita este nó." (requirement)="requirement.emit($event)" />
      <button class="btn todas" data-testid="all-decisions" (click)="all.emit()">Ver todas as decisões</button>
    }
  `,
  styles: [
    SHARED_CSS,
    `
    :host {
      display: block;
      overflow-y: auto;
      padding: var(--space-3) var(--space-4) var(--space-6);
    }
    header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-2);
    }
    h3 {
      margin: 0;
      font: 600 15px/28px var(--font-sans);
      overflow-wrap: anywhere;
    }
    .papel {
      color: var(--text-muted);
      margin-bottom: var(--space-2);
    }
    .choke {
      display: flex;
      gap: var(--space-2);
      padding: var(--space-2) 0;
    }
    .choke .icon {
      flex: none;
      margin-top: 3px;
      color: var(--warning);
    }
    .choke span {
      display: block;
      color: var(--text-muted);
    }
    .todas {
      margin-top: var(--space-4);
    }
  `,
  ],
})
export class ItemDetails {
  protected readonly icons = icons;
  readonly item = input.required<ArchitectureItem>();
  readonly textOf = input.required<(id: string) => string>();
  readonly requirement = output<string>();
  readonly all = output<void>();
  readonly closed = output<void>();
}
