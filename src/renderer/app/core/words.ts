import { Component, input } from '@angular/core';
import type { Segment } from '../../../shared/word-diff';

/**
 * Uma linha com as palavras que mudaram em `<del>` ou `<ins>`, sem separar a frase. O texto é dado do
 * documento: só entra por interpolação. O template não pode ter espaço entre os pedaços.
 */
@Component({
  selector: 'app-words',
  template: `@for (s of segments(); track $index) {@if (!s.changed) {<span>{{ s.text }}</span>} @else if (removed()) {<del>{{ s.text }}</del>} @else {<ins>{{ s.text }}</ins>}}`,
  styles: `
    del,
    ins {
      border-radius: var(--radius-sm);
      background: var(--word-bg, var(--selected));
      color: var(--word-ink, var(--text));
      font-weight: 600;
    }
    del {
      text-decoration-line: line-through;
      text-decoration-thickness: 1px;
    }
    ins {
      text-decoration-line: underline;
      text-decoration-thickness: 2px;
      text-underline-offset: 3px;
    }
  `,
})
export class Words {
  readonly segments = input.required<Segment[]>();
  readonly removed = input(false);
}
