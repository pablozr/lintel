import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, input } from '@angular/core';
import type { DiffFile } from '../../../shared/contracts';
import { documentLabel } from '../core/format';
import { formatDiff } from '../../../shared/line-format';
import { Words } from '../core/words';

/** Quanto mudou no arquivo, por escrito. Linha em branco não conta. */
export function changeSummary({ change, lines }: DiffFile): string {
  const count = (kind: 'entrou' | 'saiu') => lines.filter((line) => line.kind === kind && line.text.trim()).length;
  const added = count('entrou');
  const removed = count('saiu');
  const unit = (n: number) => `${n} ${n === 1 ? 'linha' : 'linhas'}`;
  if (change !== 'mudou') return `${change}, ${unit(change === 'novo' ? added : removed)}`;
  const left = removed === 1 ? 'saiu' : 'saíram';
  if (!added) return removed ? `${unit(removed)} ${left}` : 'mudou';
  const entered = `${unit(added)} ${added === 1 ? 'entrou' : 'entraram'}`;
  return removed ? `${entered}, ${removed} ${left}` : entered;
}

/** O que uma versão da etapa mudou nos documentos: linhas que entraram e saíram, com o contexto. */
@Component({
  selector: 'app-version-diff',
  imports: [NgTemplateOutlet, Words],
  // Sem espaço entre os trechos: a linha os mostra como estão no arquivo.
  template: `
    <ng-template #trecho let-p let-removed="removed"><span [class]="p.kind" [class.peso]="p.strong" [class.riscado]="p.del" [attr.title]="destination(p.href)">@if (p.segments.length > 1 || p.segments[0]?.changed) {<app-words [segments]="p.segments" [removed]="removed" />} @else {{{ p.text }}}</span></ng-template>
    <ng-template #texto let-line>@if (line.shape === 'rule') {<span class="regua" role="img" aria-label="Linha divisória"></span>} @else {@for (cell of line.cells; track $index) {<span [class.celula]="line.shape === 'row'">@for (p of cell; track $index) {<ng-container *ngTemplateOutlet="trecho; context: { $implicit: p, removed: line.kind === 'saiu' }" />}</span>}}</ng-template>

    @for (shown of formatted(); track shown.file.path) {
      <section data-testid="diff-file">
        <p class="nome">
          {{ label(shown.file.path) }}
          <span class="caption">{{ summary(shown.file) }}</span>
        </p>
        @for (line of shown.lines; track $index) {
          @switch (line.kind) {
            @case ('entrou') {
              <ins [class]="'linha entrou ' + line.shape" [class.cita]="line.quote" data-testid="diff-added"><ng-container *ngTemplateOutlet="texto; context: { $implicit: line }" /></ins>
            }
            @case ('saiu') {
              <del [class]="'linha saiu ' + line.shape" [class.cita]="line.quote" data-testid="diff-removed"><ng-container *ngTemplateOutlet="texto; context: { $implicit: line }" /></del>
            }
            @case ('salto') {
              <div class="linha salto" aria-label="Trecho sem mudança">⋯</div>
            }
            @default {
              <div [class]="'linha ' + line.shape" [class.cita]="line.quote"><ng-container *ngTemplateOutlet="texto; context: { $implicit: line }" /></div>
            }
          }
        }
      </section>
    } @empty {
      <p class="caption">Esta versão não mudou nenhum documento: só arquivos de apoio da etapa.</p>
    }
  `,
  styles: `
    :host {
      display: block;
      font: var(--font-ui);
    }
    section {
      margin-bottom: var(--space-3);
    }
    .nome {
      display: flex;
      align-items: baseline;
      gap: var(--space-2);
      margin: 0 0 var(--space-1);
      font-weight: 600;
    }
    .linha {
      position: relative;
      display: block;
      padding: 2px 6px 2px 20px;
      border-radius: var(--radius-sm);
      color: var(--text-muted);
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }
    .linha.heading,
    .strong,
    .peso {
      font-weight: 600;
    }
    .linha.heading {
      color: var(--text);
    }
    .entrou.heading {
      color: var(--accent-ink);
    }
    .linha.row {
      display: grid;
      grid-auto-columns: minmax(0, 1fr);
      grid-auto-flow: column;
      gap: var(--space-3);
    }
    .linha.code,
    .code {
      font-family: var(--font-mono);
      font-size: 0.92em;
    }
    .em {
      font-style: italic;
    }
    .mark {
      color: var(--accent-ink);
    }
    .riscado {
      text-decoration: line-through;
    }
    /* O destino aparece com o mouse em cima; aqui o link não abre, e por isso não tem cara de link. */
    .link,
    .image {
      text-decoration: underline dotted;
      text-underline-offset: 3px;
    }
    :is(.link, .image).riscado {
      text-decoration-line: underline line-through;
    }
    .image::before {
      content: 'Imagem: ';
    }
    .cita > span {
      display: block;
      padding-left: var(--space-2);
      border-left: 2px solid var(--border-strong);
    }
    .regua {
      display: block;
      margin: 9px 0;
      border-top: 1px solid var(--border-strong);
    }
    /* O sinal diz o que a cor diz, e não entra no texto lido nem copiado. */
    .entrou::before,
    .saiu::before {
      position: absolute;
      left: 6px;
      font-weight: 600;
    }
    .entrou::before {
      content: '+' / '';
    }
    .saiu::before {
      content: '−' / '';
    }
    .entrou {
      background: var(--accent-subtle);
      color: var(--accent-ink);
      text-decoration: none;
      --word-ink: var(--accent-ink);
    }
    .saiu {
      background: var(--hover);
      text-decoration: none;
    }
    .salto {
      color: var(--text-subtle);
      text-align: center;
    }
  `,
})
export class VersionDiff {
  protected readonly summary = changeSummary;
  readonly files = input.required<DiffFile[]>();
  protected readonly formatted = computed(() => formatDiff(this.files()));

  protected label(path: string): string {
    return documentLabel(path);
  }

  /** O conteúdo embutido no endereço (`data:`) não diz nada a quem lê. */
  protected destination(href?: string): string | null {
    return href && !/^data:/i.test(href) ? href : null;
  }
}
