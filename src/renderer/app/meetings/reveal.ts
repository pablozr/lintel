/** Quadros com o destino parado até dar por assentado. A rolagem suave leva um ou dois para começar. */
const STILL = 5;
/** Teto de ajustes, perto de 2 s: nada fica corrigindo a rolagem para sempre. */
const LIMIT = 120;
/** O que a pessoa faz para rolar: dali em diante a tela é dela. */
const TAKEOVER = ['wheel', 'pointerdown', 'keydown'] as const;

/** Quem rola a transcrição: o painel em que ela está, na etapa ou na aba Fontes. */
export function scrollBox(host: HTMLElement): HTMLElement | null {
  let box = host.parentElement;
  while (box && !(box.scrollHeight > box.clientHeight && /auto|scroll/.test(getComputedStyle(box).overflowY))) box = box.parentElement;
  return box ?? null;
}

/**
 * Faz uma mudança que altera a altura dos turnos sem tirar do lugar o que a pessoa lê: o primeiro turno
 * à vista volta para onde estava. A ancoragem do próprio Chromium não segura a posição nesse caso.
 */
export function keepPlace(host: HTMLElement, box: HTMLElement | null, change: () => void): void {
  const edge = box?.getBoundingClientRect().top ?? 0;
  const turn = box && [...host.querySelectorAll('.turno')].find((t) => t.getBoundingClientRect().bottom > edge);
  if (!box || !turn) return change();
  const before = turn.getBoundingClientRect().top;
  change();
  const moved = turn.getBoundingClientRect().top - before;
  if (moved) box.scrollTop += moved;
}

/**
 * Leva uma fala à vista. Logo ao abrir, os turnos fora dela têm só altura estimada (content-visibility)
 * e ganham a real aos poucos, o que empurra o destino: confere a cada quadro até ele parar.
 */
export class Reveal {
  private frame = 0;
  private target: Element | null = null;

  show(element: Element, block: 'center' | 'nearest', smooth = false): void {
    // Tocar a fala que acabou de ser centralizada não troca o centro pela borda.
    if (element === this.target && block === 'nearest') return;
    this.stop();
    this.target = element;
    for (const type of TAKEOVER) window.addEventListener(type, this.stop, { capture: true, passive: true });

    // Longe, a rolagem suave miraria a posição estimada; só perto o caminho já está desenhado.
    const { top, bottom } = element.getBoundingClientRect();
    let gliding = smooth && bottom > -window.innerHeight && top < 2 * window.innerHeight;
    element.scrollIntoView({ block, behavior: gliding ? 'smooth' : 'auto' });

    let last = NaN;
    let still = 0;
    let left = LIMIT;
    const check = (): void => {
      if (!gliding) element.scrollIntoView({ block });
      const now = element.getBoundingClientRect().top;
      still = Math.abs(now - last) < 1 ? still + 1 : 0;
      last = now;
      if (still >= STILL) {
        if (!gliding) return this.stop();
        // A suave parou: daqui em diante só corrige o que ela errou.
        gliding = false;
        still = 0;
      }
      if (--left > 0) this.frame = requestAnimationFrame(check);
      else this.stop();
    };
    this.frame = requestAnimationFrame(check);
  }

  readonly stop = (): void => {
    if (!this.target) return;
    cancelAnimationFrame(this.frame);
    this.target = null;
    for (const type of TAKEOVER) window.removeEventListener(type, this.stop, { capture: true });
  };
}
