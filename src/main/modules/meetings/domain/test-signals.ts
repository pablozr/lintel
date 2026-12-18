/** Sinais sintéticos para os testes do eco: fala, eco de alto-falante e PCM com ruído de fundo. */

export const RATE = 16_000;

/** Gerador determinístico, para o teste não variar entre rodadas. */
export function random(seed: number): () => number {
  let x = seed;
  return () => {
    x = (x * 1_103_515_245 + 12_345) % 2_147_483_648;
    return x / 2_147_483_648;
  };
}

/** Rajadas de ruído de 150 a 400 ms com pausas de 50 a 500 ms: liga e desliga como fala. */
export function speechLike(seconds: number, seed: number, from = 0): Float32Array {
  const rnd = random(seed);
  const out = new Float32Array(seconds * RATE);
  let i = from * RATE;
  while (i < out.length) {
    const on = Math.floor((0.15 + rnd() * 0.25) * RATE);
    const level = 0.1 + rnd() * 0.3;
    for (let k = 0; k < on && i < out.length; k++, i++) out[i] = (rnd() - 0.5) * 2 * level;
    i += Math.floor((0.05 + rnd() * 0.45) * RATE);
  }
  return out;
}

/** O som da chamada saindo do alto-falante: atrasado, mais baixo e abafado pela sala. */
export function echoOf(system: Float32Array, delayMs: number, gain: number): Float32Array {
  const delay = (delayMs * RATE) / 1000;
  const out = new Float32Array(system.length);
  let lowpass = 0;
  for (let i = delay; i < system.length; i++) {
    lowpass = 0.7 * lowpass + 0.3 * system[i - delay]!;
    out[i] = lowpass * gain;
  }
  return out;
}

export function pcm(...signals: Float32Array[]): Int16Array {
  const rnd = random(99);
  const out = new Int16Array(signals[0]!.length);
  for (let i = 0; i < out.length; i++) {
    // Ruído de fundo de -60 dBFS, como um microfone de notebook numa sala quieta.
    const sum = signals.reduce((acc, s) => acc + s[i]!, 0) + (rnd() - 0.5) * 0.002;
    out[i] = Math.max(-32768, Math.min(32767, Math.round(sum * 32767)));
  }
  return out;
}
