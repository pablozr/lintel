/**
 * Passa-baixa por sinc janelada, em fluxo: o resultado não depende de como a entrada é fatiada.
 * É o que leva o áudio importado à taxa das trilhas (ADR-0046).
 */
const ZERO_CROSSINGS = 13;

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);

export class Resampler {
  private readonly half: number;
  private readonly cutoff: number;
  private readonly kernels = new Map<number, Float32Array>();
  private buffer = new Float32Array(0);
  /** A posição, na entrada, de buffer[0]. */
  private start = 0;
  private received = 0;
  private made = 0;

  constructor(private readonly inRate: number, private readonly outRate: number) {
    this.cutoff = (0.47 * Math.min(inRate, outRate)) / inRate;
    this.half = Math.ceil(ZERO_CROSSINGS / (2 * this.cutoff));
  }

  push(input: Float32Array): Float32Array {
    this.append(input);
    this.received += input.length;
    // Só sai a amostra cujo filtro inteiro já chegou.
    const ready = Math.max(0, Math.ceil(((this.received - this.half) * this.outRate) / this.inRate));
    return this.produce(ready);
  }

  flush(): Float32Array {
    this.append(new Float32Array(this.half + 1));
    return this.produce(Math.round((this.received * this.outRate) / this.inRate));
  }

  private append(input: Float32Array): void {
    // Descarta o que nenhuma saída futura alcança.
    const first = Math.floor((this.made * this.inRate) / this.outRate) - this.half;
    const drop = Math.max(0, Math.min(this.buffer.length, first - this.start));
    const next = new Float32Array(this.buffer.length - drop + input.length);
    next.set(this.buffer.subarray(drop));
    next.set(input, this.buffer.length - drop);
    this.buffer = next;
    this.start += drop;
  }

  private produce(until: number): Float32Array {
    const out = new Float32Array(Math.max(0, until - this.made));
    for (let i = 0; i < out.length; i++, this.made++) {
      const position = this.made * this.inRate;
      const phase = position % this.outRate;
      const from = (position - phase) / this.outRate - this.half + 1 - this.start;
      const kernel = this.kernel(phase);
      let sum = 0;
      const last = Math.min(kernel.length, this.buffer.length - from);
      for (let k = Math.max(0, -from); k < last; k++) sum += kernel[k]! * this.buffer[from + k]!;
      out[i] = sum;
    }
    return out;
  }

  private kernel(phase: number): Float32Array {
    const key = phase / gcd(this.inRate, this.outRate);
    let kernel = this.kernels.get(key);
    if (kernel) return kernel;
    kernel = new Float32Array(2 * this.half);
    const fraction = phase / this.outRate;
    let total = 0;
    for (let k = 0; k < kernel.length; k++) {
      const x = k - this.half + 1 - fraction;
      const t = 2 * Math.PI * this.cutoff * x;
      const sinc = x === 0 ? 1 : Math.sin(t) / t;
      const w = x / this.half;
      const window = Math.abs(w) >= 1 ? 0 : 0.42 + 0.5 * Math.cos(Math.PI * w) + 0.08 * Math.cos(2 * Math.PI * w);
      kernel[k] = 2 * this.cutoff * sinc * window;
      total += kernel[k]!;
    }
    for (let k = 0; k < kernel.length; k++) kernel[k]! /= total;
    this.kernels.set(key, kernel);
    return kernel;
  }
}
