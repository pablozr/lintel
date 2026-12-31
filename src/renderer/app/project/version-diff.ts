import { Component, computed, input } from '@angular/core';
import type { DiffFile } from '../../../shared/contracts';
import { documentLabel } from '../core/format';
import { markDiff } from '../../../shared/word-diff';
import { Words } from '../core/words';

const CHANGE_LABEL: Record<DiffFile['change'], string> = { novo: 'novo', mudou: 'mudou', apagado: 'apagado' };

/** O que uma versão da etapa mudou nos documentos: linhas que entraram e saíram, com o contexto. */
@Component({
  selector: 'app-version-diff',
  imports: [Words],
  template: `
    @for (file of files(); track file.path) {
      <section data-testid="diff-file">
        <p class="nome">
          {{ label(file.path) }}
          <span class="caption">{{ changeLabel[file.change] }}</span>
        </p>
        @for (line of file.lines; track $index) {
          @switch (line.kind) {
            @case ('entrou') {
              <ins class="linha entrou" data-testid="diff-added">@if (words().get(line); as s) {<app-words [segments]="s" />} @else {{{ line.text }}}</ins>
            }
            @case ('saiu') {
              <del class="linha saiu" data-testid="diff-removed">@if (words().get(line); as s) {<app-words [segments]="s" [removed]="true" />} @else {{{ line.text }}}</del>
            }
            @case ('salto') {
              <div class="linha salto" aria-label="Trecho sem mudança">⋯</div>
            }
            @default {
              <div class="linha">{{ line.text }}</div>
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
      display: block;
      padding: 2px 6px;
      border-radius: var(--radius-sm);
      color: var(--text-muted);
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }
    .entrou {
      background: var(--accent-subtle);
      color: var(--accent-ink);
      text-decoration: none;
      --word-ink: var(--accent-ink);
    }
    .saiu {
      --text-subtle: var(--text-muted);
      color: var(--text-subtle);
    }
    .salto {
      color: var(--text-subtle);
      text-align: center;
    }
  `,
})
export class VersionDiff {
  protected readonly changeLabel = CHANGE_LABEL;
  readonly files = input.required<DiffFile[]>();
  protected readonly words = computed(() => markDiff(this.files()));

  protected label(path: string): string {
    return documentLabel(path);
  }
}
