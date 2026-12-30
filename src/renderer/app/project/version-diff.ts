import { Component, input } from '@angular/core';
import type { DiffFile } from '../../../shared/contracts';
import { documentLabel } from '../core/format';

const CHANGE_LABEL: Record<DiffFile['change'], string> = { novo: 'novo', mudou: 'mudou', apagado: 'apagado' };

/** O que uma versão da etapa mudou nos documentos: linhas que entraram e saíram, com o contexto. */
@Component({
  selector: 'app-version-diff',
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
              <ins class="linha entrou" data-testid="diff-added">{{ line.text }}</ins>
            }
            @case ('saiu') {
              <del class="linha saiu" data-testid="diff-removed">{{ line.text }}</del>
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

  protected label(path: string): string {
    return documentLabel(path);
  }
}
