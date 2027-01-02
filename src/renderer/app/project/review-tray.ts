import { afterNextRender, Component, computed, ElementRef, inject, Injector, input, model, output } from '@angular/core';
import { icons } from '../core/icons';
import { humanizeMeetingIds } from '../core/format';
import { commentKey, type ReviewComment } from '../core/review';

/** Os comentários por enviar: uma linha cada, com um só aberto por vez, para o documento ficar com a altura. */
@Component({
  selector: 'app-review-tray',
  template: `
    <div class="cabeca">
      <span class="caption">Revisão · {{ comments().length }}</span>
      <span class="caption dica">Os comentários vão juntos para o agente da etapa.</span>
      <button class="btn btn-ghost" (click)="discard.emit()">Descartar</button>
      <button class="btn btn-primary" data-testid="review-send" [disabled]="!ready()" (click)="send.emit()">Enviar revisão</button>
    </div>
    <div class="itens">
      @for (c of comments(); track key(c); let i = $index) {
        @let aberto = open() === key(c);
        <div class="item">
          <div class="corpo">
            <button
              class="linha"
              data-testid="review-row"
              [attr.aria-expanded]="aberto"
              [attr.aria-controls]="'comentario-' + i"
              [title]="c.excerpt"
              (click)="toggle(c)"
            >
              <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="aberto ? icons.chevronDown : icons.chevronRight" /></svg>
              <span class="trecho">{{ humanize(c.excerpt) }}</span>
              @if (!aberto) {
                <span class="resumo" [class.falta]="!c.note.trim()">{{ c.note.trim() || 'Falta escrever' }}</span>
              }
            </button>
            <!-- Fechado, o campo só se esconde: o texto e o cursor continuam onde estavam. -->
            <textarea
              class="input nota"
              data-testid="review-note"
              rows="1"
              placeholder="O que mudar aqui? Ctrl+Enter envia a revisão"
              [id]="'comentario-' + i"
              [hidden]="!aberto"
              [attr.aria-label]="'Comentário sobre: ' + humanize(c.excerpt)"
              [attr.data-review]="key(c)"
              [value]="c.note"
              (input)="note.emit({ comment: c, text: $any($event.target).value })"
              (keydown.control.enter)="send.emit()"
              (keydown.escape)="close($event, i)"
            ></textarea>
          </div>
          <button class="btn btn-ghost icone" title="Tirar o comentário" aria-label="Tirar o comentário" (click)="take(c, i)">
            <svg viewBox="0 0 24 24"><path [attr.d]="icons.x" /></svg>
          </button>
        </div>
      }
    </div>
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
    }
    .cabeca {
      display: flex;
      flex: none;
      align-items: center;
      gap: var(--space-2);
      min-height: 32px;
    }
    .cabeca .dica {
      flex: 1;
      color: var(--text-subtle);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .itens {
      margin-top: 2px;
      overflow-y: auto;
    }
    .item {
      display: flex;
      align-items: flex-start;
      gap: var(--space-2);
    }
    .corpo {
      flex: 1;
      min-width: 0;
    }
    .linha {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      width: 100%;
      height: 28px;
      padding: 0 var(--space-2) 0 var(--space-1);
      border: 0;
      border-radius: var(--radius-md);
      background: transparent;
      color: var(--text-muted);
      font: var(--font-ui);
      text-align: left;
      cursor: pointer;
    }
    .linha:hover {
      background: var(--hover);
    }
    .linha:focus-visible {
      outline-offset: -2px;
    }
    .trecho,
    .resumo {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .trecho {
      flex: 0 1 auto;
    }
    .resumo {
      flex: 1 1 50%;
      color: var(--text);
    }
    .resumo.falta {
      color: var(--text-subtle);
    }
    /* Cresce com o texto, até quatro linhas. */
    .nota {
      display: block;
      field-sizing: content;
      max-height: 94px;
      padding: 5px var(--space-3);
      resize: none;
    }
    .nota:focus {
      box-shadow: none;
    }
    .nota[hidden] {
      display: none;
    }
  `,
})
export class ReviewTray {
  readonly comments = input.required<readonly ReviewComment[]>();
  /** O comentário aberto, por `commentKey`. */
  readonly open = model<string | null>(null);
  readonly note = output<{ comment: ReviewComment; text: string }>();
  readonly remove = output<ReviewComment>();
  readonly discard = output<void>();
  readonly send = output<void>();

  protected readonly icons = icons;
  protected readonly key = commentKey;
  protected readonly humanize = humanizeMeetingIds;
  protected readonly ready = computed(() => this.comments().some((c) => c.note.trim()));
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  protected toggle(comment: ReviewComment): void {
    const key = commentKey(comment);
    this.open.set(this.open() === key ? null : key);
    if (this.open()) this.focus(() => this.host.nativeElement.querySelector('textarea:not([hidden])'));
  }

  /** Esc fecha o campo e devolve o foco à linha dele, sem mexer no que está em volta. */
  protected close(event: Event, index: number): void {
    event.preventDefault();
    event.stopPropagation();
    this.open.set(null);
    this.focus(() => this.row(index));
  }

  /** O foco vai para o comentário que tomou o lugar, ou para o último. */
  protected take(comment: ReviewComment, index: number): void {
    this.remove.emit(comment);
    this.focus(() => this.row(index) ?? this.row(index - 1));
  }

  private row(index: number): HTMLElement | null {
    return this.host.nativeElement.querySelectorAll<HTMLElement>('.linha')[index] ?? null;
  }

  private focus(target: () => HTMLElement | null): void {
    afterNextRender(() => target()?.focus(), { injector: this.injector });
  }
}
