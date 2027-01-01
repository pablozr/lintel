import { Component, computed, input } from '@angular/core';
import type { DiffFile } from '../../../shared/contracts';
import { documentLabel } from '../core/format';
import { markDiff } from '../../../shared/word-diff';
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

/** O hífen de lista do Markdown, ao lado do sinal da margem, parecia outra linha que saiu. O asterisco fica: trocar um pelo outro é uma mudança. */
export function bulleted(files: readonly DiffFile[]): DiffFile[] {
  return files.map((file) => ({ ...file, lines: file.lines.map((line) => ({ ...line, text: line.text.replace(/^(\s*)-(?= )/, '$1•') })) }));
}

/** O que uma versão da etapa mudou nos documentos: linhas que entraram e saíram, com o contexto. */
@Component({
  selector: 'app-version-diff',
  imports: [Words],
  template: `
    @for (file of shown(); track file.path) {
      <section data-testid="diff-file">
        <p class="nome">
          {{ label(file.path) }}
          <span class="caption">{{ summary(file) }}</span>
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
      position: relative;
      display: block;
      padding: 2px 6px 2px 20px;
      border-radius: var(--radius-sm);
      color: var(--text-muted);
      white-space: pre-wrap;
      overflow-wrap: anywhere;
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
  protected readonly shown = computed(() => bulleted(this.files()));
  protected readonly words = computed(() => markDiff(this.shown()));

  protected label(path: string): string {
    return documentLabel(path);
  }
}
