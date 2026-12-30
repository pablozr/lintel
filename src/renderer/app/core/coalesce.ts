/**
 * Junta o que chega em rajada: o primeiro item passa na hora e os seguintes saem juntos, na ordem,
 * no máximo uma vez a cada `ms`. `flush` entrega o que está esperando; `drop` joga fora.
 */
export function coalescer<T>(apply: (items: T[]) => void, ms: number): { push(item: T): void; flush(): void; drop(): void } {
  let waiting: T[] = [];
  let timer: ReturnType<typeof setTimeout> | null = null;
  const tick = () => {
    const items = waiting;
    waiting = [];
    // Sem nada na espera, a rajada acabou: o próximo item volta a passar na hora.
    timer = items.length ? setTimeout(tick, ms) : null;
    if (items.length) apply(items);
  };
  return {
    push(item) {
      waiting.push(item);
      if (timer === null) tick();
    },
    flush() {
      const items = waiting;
      waiting = [];
      if (items.length) apply(items);
    },
    drop() {
      waiting = [];
      if (timer !== null) clearTimeout(timer);
      timer = null;
    },
  };
}
