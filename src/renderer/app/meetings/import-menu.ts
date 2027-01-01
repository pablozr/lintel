import { Component, ElementRef, inject, output, signal } from '@angular/core';

export type ImportKind = 'vtt' | 'audio';

/** Um botão só para as duas importações: o painel é estreito para três botões no topo. */
@Component({
  selector: 'app-import-menu',
  host: { '(document:click)': 'dismiss($event)', '(keydown.escape)': 'open.set(false)' },
  template: `
    <button class="btn btn-ghost" data-testid="import-menu" aria-haspopup="menu" [attr.aria-expanded]="open()" (click)="open.set(!open())">Importar…</button>
    @if (open()) {
      <span class="menu" role="menu">
        <button role="menuitem" data-testid="import-transcript" (click)="choose('vtt')">Transcrição pronta (.vtt)…</button>
        <button role="menuitem" data-testid="import-recording" (click)="choose('audio')">Áudio ou vídeo…</button>
      </span>
    }
  `,
  styles: `
    :host {
      position: relative;
      display: inline-flex;
    }
    .menu {
      top: 32px;
      right: 0;
      min-width: 232px;
    }
    :host(.a-esquerda) .menu {
      right: auto;
      left: 0;
    }
    .menu button {
      margin: 0;
    }
  `,
})
export class ImportMenu {
  readonly chosen = output<ImportKind>();
  protected readonly open = signal(false);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected choose(kind: ImportKind): void {
    this.open.set(false);
    this.chosen.emit(kind);
  }

  protected dismiss(event: Event): void {
    if (!this.host.nativeElement.contains(event.target as Node)) this.open.set(false);
  }
}
