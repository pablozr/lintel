import { Component, input, output } from '@angular/core';
import type { DiffFile } from '../../../shared/contracts';
import { documentLabel } from '../core/format';
import { icons } from '../core/icons';

const CHANGE_LABEL: Record<DiffFile['change'], string> = { novo: 'novo', mudou: 'mudou', apagado: 'apagado' };

/** O que uma versão da etapa mudou nos documentos: linhas que entraram e saíram, com o contexto. */
@Component({
  selector: 'app-version-diff',
  template: `
    <button class="btn btn-ghost voltar" data-testid="diff-close" (click)="closed.emit()">
      <svg viewBox="0 0 24 24"><path [attr.d]="icons.arrowLeft" /></svg>
      Documento
    </button>
    <p class="label">Mudanças · <span class="mono hash">{{ hash().slice(0, 7) }}</span></p>
    <h2 class="doc-title">{{ title() }}</h2>
    @for (file of files(); track file.path) {
      <section class="arquivo" data-testid="diff-file">
        <p class="nome">
          {{ label(file.path) }}
          <span class="caption">{{ changeLabel[file.change] }}</span>
        </p>
        <div class="linhas mono">
          @for (line of file.lines; track $index) {
            @switch (line.kind) {
              @case ('entrou') {
                <div class="linha entrou" data-testid="diff-added"><span class="sinal">+</span>{{ line.text }}</div>
              }
              @case ('saiu') {
                <div class="linha saiu" data-testid="diff-removed"><span class="sinal">−</span>{{ line.text }}</div>
              }
              @case ('salto') {
                <div class="linha salto" aria-label="Trecho sem mudança">⋯</div>
              }
              @default {
                <div class="linha"><span class="sinal"></span>{{ line.text }}</div>
              }
            }
          }
        </div>
      </section>
    } @empty {
      <p class="caption">Esta versão não mudou nenhum documento: só arquivos de apoio da etapa.</p>
    }
  `,
  styles: `
    :host {
      display: block;
    }
    .voltar {
      margin: 0 0 var(--space-3) calc(var(--space-2) * -1);
    }
    .doc-title {
      margin: 6px 0 var(--space-4);
      font: 600 20px/26px var(--font-sans);
      letter-spacing: -0.02em;
    }
    .arquivo {
      margin-bottom: var(--space-4);
    }
    .hash {
      text-transform: none;
    }
    .nome {
      display: flex;
      align-items: baseline;
      gap: var(--space-2);
      margin: 0 0 var(--space-2);
      font: var(--font-ui);
      font-weight: 600;
    }
    .linhas {
      border: 1px solid var(--hair);
      border-radius: var(--radius-sm);
      overflow: hidden;
      font-size: 12px;
      line-height: 18px;
    }
    .linha {
      display: flex;
      padding: 1px var(--space-2) 1px 0;
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }
    .sinal {
      flex: none;
      width: 20px;
      text-align: center;
      color: var(--text-subtle);
      user-select: none;
    }
    .entrou {
      background: color-mix(in srgb, var(--success) 14%, transparent);
    }
    .entrou .sinal {
      color: var(--success);
    }
    .saiu {
      background: color-mix(in srgb, var(--danger) 12%, transparent);
    }
    .saiu .sinal {
      color: var(--danger);
    }
    .salto {
      justify-content: center;
      padding: 0;
      background: var(--hair);
      color: var(--text-subtle);
    }
  `,
})
export class VersionDiff {
  protected readonly icons = icons;
  protected readonly changeLabel = CHANGE_LABEL;
  readonly files = input.required<DiffFile[]>();
  readonly hash = input.required<string>();
  /** A mensagem do commit da versão, já legível. */
  readonly title = input.required<string>();
  readonly closed = output<void>();

  protected label(path: string): string {
    return documentLabel(path);
  }
}
