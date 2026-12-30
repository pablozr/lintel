import { Component, inject } from '@angular/core';
import { Appearance } from '../core/appearance';
import { icons } from '../core/icons';

/** Escolha do tema por amostra: uma janela do Lintel em miniatura, nas cores de cada tema. */
@Component({
  selector: 'app-theme-picker',
  host: { role: 'group' },
  template: `
    @for (t of themes; track t.id) {
      <button
        class="tema"
        [attr.data-testid]="'theme-' + t.id"
        [attr.aria-pressed]="look.settings().theme === t.id"
        (click)="look.set({ theme: t.id, materials: look.settings().materials })"
      >
        <span class="amostra" aria-hidden="true">
          @for (tone of t.tones; track tone) {
            <span class="tela" [class]="tone">
              <span class="lateral"><i></i><i></i><i></i></span>
              <span class="folha"><b></b><i></i><i></i><i></i><u></u></span>
            </span>
          }
        </span>
        <span class="ui">
          {{ t.label }}
          <svg class="icon visto" viewBox="0 0 24 24"><path [attr.d]="icons.check" /></svg>
        </span>
        <span class="caption">{{ t.hint }}</span>
      </button>
    }
  `,
  styles: `
    :host {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: var(--space-4);
      margin: 10px 0 var(--space-6);
    }
    .tema {
      display: grid;
      gap: 2px;
      padding: 0;
      border: 0;
      border-radius: var(--radius-lg);
      background: transparent;
      text-align: left;
      cursor: pointer;
    }
    .tema:focus-visible {
      outline-offset: 4px;
    }
    /* A amostra é uma janela do Lintel em miniatura, nas cores de cada tema (as do DESIGN.md). */
    .amostra {
      display: grid;
      aspect-ratio: 16 / 10;
      margin-bottom: var(--space-2);
      overflow: hidden;
      border-radius: var(--radius-lg);
      box-shadow: 0 0 0 1px var(--border);
      transition: box-shadow var(--motion-fast) var(--motion-easing);
    }
    .tema:hover .amostra {
      box-shadow: 0 0 0 1px var(--border-strong);
    }
    .tema[aria-pressed='true'] .amostra {
      box-shadow: 0 0 0 2px var(--accent);
    }
    .visto {
      width: 14px;
      height: 14px;
      color: var(--accent-ink);
      visibility: hidden;
    }
    .tema[aria-pressed='true'] .visto {
      visibility: visible;
    }
    .tela {
      grid-area: 1 / 1;
      display: flex;
      padding-top: 10%;
      background: var(--moldura);
    }
    .tela.claro {
      --moldura: #ebe9e2;
      --folha: #fdfcfa;
      --traco: #dedbd3;
      --titulo: #57534c;
      --acao: #1e6b5d;
    }
    .tela.escuro {
      --moldura: #0d0e0f;
      --folha: #1d1f21;
      --traco: #3a3d41;
      --titulo: #a6a49d;
      --acao: #5bc2ae;
    }
    /* Sistema: os dois temas na mesma janela, cortados na diagonal da marca. */
    .tela + .tela {
      clip-path: polygon(62% 0, 100% 0, 100% 100%, 38% 100%);
    }
    .lateral {
      display: grid;
      align-content: start;
      gap: 6px;
      width: 24%;
      padding: 8px 10px;
    }
    .lateral i,
    .folha i,
    .folha b {
      height: 4px;
      border-radius: 2px;
      background: var(--traco);
    }
    .folha {
      flex: 1;
      display: grid;
      align-content: start;
      gap: 7px;
      padding: 14px;
      border-top-left-radius: 6px;
      background: var(--folha);
    }
    .folha b {
      width: 45%;
      height: 6px;
      border-radius: 3px;
      margin-bottom: 3px;
      background: var(--titulo);
    }
    .folha i:nth-of-type(3) {
      width: 70%;
    }
    .folha u {
      width: 34px;
      height: 10px;
      margin-top: 3px;
      border-radius: 3px;
      background: var(--acao);
    }
    .ui {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      font: var(--font-ui);
    }
  `,
})
export class ThemePicker {
  protected readonly look = inject(Appearance);
  protected readonly icons = icons;
  protected readonly themes = [
    { id: 'sistema', label: 'Sistema', hint: 'Segue o tema do Windows.', tones: ['claro', 'escuro'] },
    { id: 'claro', label: 'Claro', hint: 'Papel e tinta.', tones: ['claro'] },
    { id: 'escuro', label: 'Escuro', hint: 'Grafite.', tones: ['escuro'] },
  ] as const;
}
