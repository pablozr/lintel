import { DestroyRef, inject, Injectable, signal } from '@angular/core';

/** Largura da janela, para o layout decidir o que cabe (a sidebar recolhe sozinha abaixo de 1440px). */
@Injectable({ providedIn: 'root' })
export class Viewport {
  readonly width = signal(window.innerWidth);

  constructor() {
    const sync = () => this.width.set(window.innerWidth);
    window.addEventListener('resize', sync);
    inject(DestroyRef).onDestroy(() => window.removeEventListener('resize', sync));
  }
}
