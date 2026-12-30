import { Component, type ElementRef, effect, inject, viewChild } from '@angular/core';
import { Confirm } from '../core/confirm';

/** A pergunta do `Confirm`. O foco cai em Cancelar: um Enter sem querer não apaga nada. */
@Component({
  selector: 'app-confirm-dialog',
  template: `
    <dialog #dialog class="dialogo" role="alertdialog" data-testid="confirm-dialog" aria-labelledby="confirmar-titulo" aria-describedby="confirmar-texto" (cancel)="$event.preventDefault(); confirm.answer(false)">
      @if (confirm.question(); as q) {
        <h2 class="titulo" id="confirmar-titulo">{{ q.title }}</h2>
        <p id="confirmar-texto">{{ q.text }}</p>
      }
      <div class="acoes">
        <button class="btn" data-testid="confirm-no" (click)="confirm.answer(false)">Cancelar</button>
        <button class="btn" [class.perigo]="confirm.question()?.danger" data-testid="confirm-yes" (click)="confirm.answer(true)">{{ confirm.question()?.action }}</button>
      </div>
    </dialog>
  `,
  styles: `
    .dialogo {
      width: 420px;
    }
    /* Nome comprido sem espaço quebra em vez de ser cortado. */
    h2,
    p {
      overflow-wrap: anywhere;
    }
  `,
})
export class ConfirmDialog {
  protected readonly confirm = inject(Confirm);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  constructor() {
    effect((onCleanup) => {
      const dialog = this.dialog().nativeElement;
      if (!this.confirm.question()) return dialog.close();
      if (!dialog.open) dialog.showModal();
      // Os atalhos da tela escutam a janela: a tecla para aqui, antes deles. Enter, Tab e Esc são do navegador e seguem valendo.
      const hold = (event: KeyboardEvent) => event.stopPropagation();
      window.addEventListener('keydown', hold, true);
      onCleanup(() => window.removeEventListener('keydown', hold, true));
    });
  }
}
