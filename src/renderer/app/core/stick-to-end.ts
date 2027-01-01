import { signal } from '@angular/core';

/** A esta distância, em pixels, quem desce já está de volta ao fim. */
const NEAR = 70;

type Scroller = Pick<HTMLElement, 'scrollTop' | 'scrollHeight' | 'clientHeight'>;

/**
 * Acompanha o fim de uma lista que cresce só enquanto a pessoa está nele. Subir solta; descer até
 * perto do fim, ou pedir, volta a acompanhar.
 *
 * A rolagem do próprio código e a do navegador chegam pelo mesmo evento que a da pessoa. O que
 * separa: o código só leva ao fim, e o navegador só puxa para cima quando o conteúdo encolheu.
 */
export class StickToEnd {
  readonly following = signal(true);
  /** O fim está fora de vista e a tela não vai até ele sozinha. */
  readonly away = signal(false);
  /** Como a área estava na última conferida. */
  private last = { top: 0, gap: 0, height: 0 };

  constructor(private readonly scroller: () => Scroller) {}

  /** Outra conversa: volta a acompanhar, e a próxima medida leva ao fim. */
  reset(): void {
    this.following.set(true);
    this.away.set(false);
  }

  reveal(): void {
    this.reset();
    this.settle();
  }

  /** A pessoa abriu um bloco: o que ela quer ler fica onde está. */
  hold(): void {
    this.following.set(false);
  }

  /** A área rolou, por quem quer que seja. */
  scrolled(): void {
    const now = this.measure();
    if (!now) return;
    if (now.top < this.last.top && now.gap > 1 && now.height >= this.last.height) this.following.set(false);
    else if (now.top > this.last.top && now.gap <= NEAR) this.following.set(true);
    this.mark(now);
  }

  /** O conteúdo ou a área mudou de tamanho. */
  settle(): void {
    let now = this.measure();
    if (!now) return;
    // O que estava abaixo sumiu, e a pessoa ficou no fim sem rolar.
    if (now.gap <= 1 && this.last.gap > 1) this.following.set(true);
    if (this.following() && now.gap > 0) {
      const el = this.scroller();
      el.scrollTop = el.scrollHeight;
      now = this.measure()!;
    }
    this.mark(now);
  }

  /** Null com o painel fechado: sem altura, não há posição que valha. */
  private measure() {
    const { scrollTop: top, scrollHeight: height, clientHeight } = this.scroller();
    return clientHeight ? { top, height, gap: height - clientHeight - top } : null;
  }

  private mark(now: NonNullable<ReturnType<StickToEnd['measure']>>): void {
    this.last = now;
    this.away.set(!this.following() && now.gap > NEAR);
  }
}
