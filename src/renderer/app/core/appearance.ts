import { DestroyRef, effect, inject, Injectable, signal } from '@angular/core';
import type { Appearance as AppearanceSettings } from '../../../shared/contracts';
import { LINTEL_API } from './api';
import { errorMessage } from './format';

/** Liga um signal a uma media query do CSS e acompanha as mudanças. */
function mediaSignal(query: string, destroy: DestroyRef) {
  const media = matchMedia(query);
  const value = signal(media.matches);
  const listener = (e: MediaQueryListEvent) => value.set(e.matches);
  media.addEventListener('change', listener);
  destroy.onDestroy(() => media.removeEventListener('change', listener));
  return value.asReadonly();
}

/**
 * Tema e materiais de Configurações → Aparência. O tema vai para o main (nativeTheme), e o CSS
 * segue pelo prefers-color-scheme; os materiais desligados viram `data-materiais="off"` no <html>.
 */
@Injectable({ providedIn: 'root' })
export class Appearance {
  private readonly api = inject(LINTEL_API);
  private readonly destroy = inject(DestroyRef);

  readonly settings = signal<AppearanceSettings>({ theme: 'escuro', materials: true });
  readonly error = signal<string | null>(null);
  readonly dark = mediaSignal('(prefers-color-scheme: dark)', this.destroy);
  readonly reducedMotion = mediaSignal('(prefers-reduced-motion: reduce)', this.destroy);
  /** A janela tem foco e está visível: sem isso, nada anima. */
  readonly focused = signal(document.hasFocus() && !document.hidden);

  constructor() {
    void this.api.settings.get().then((s) => this.settings.set(s.appearance));
    effect(() => {
      document.documentElement.dataset['materiais'] = this.settings().materials ? 'on' : 'off';
    });
    const sync = () => this.focused.set(document.hasFocus() && !document.hidden);
    for (const [target, type] of [
      [window, 'focus'],
      [window, 'blur'],
      [document, 'visibilitychange'],
    ] as const) {
      target.addEventListener(type, sync);
      this.destroy.onDestroy(() => target.removeEventListener(type, sync));
    }
  }

  async set(next: AppearanceSettings): Promise<void> {
    const before = this.settings();
    this.settings.set(next);
    this.error.set(null);
    try {
      this.settings.set((await this.api.settings.setAppearance(next)).appearance);
    } catch (error) {
      this.settings.set(before);
      this.error.set(errorMessage(error));
    }
  }
}
