import { Resampler } from './resample';

/** O que o decodificador entrega de um arquivo, em fluxo, convertido para as trilhas do app (ADR-0046). */
export class PcmStream {
  private resampler: Resampler | null = null;
  private rate = 0;
  /** Segundos já entregues ao conversor: onde o próximo pedaço deveria começar. */
  private clock = 0;
  private readonly block: Int16Array;
  private filled = 0;

  constructor(private readonly outRate: number, private readonly maxSeconds: number) {
    this.block = new Int16Array(outRate);
  }

  /**
   * Um pedaço decodificado: os canais, a taxa e o instante dele no arquivo, em segundos. Devolve blocos
   * de PCM 16 bits mono de até um segundo. Lança `longo` ou `corrompido`.
   */
  *push(channels: readonly Float32Array[], sampleRate: number, timestamp: number): Generator<Uint8Array> {
    if (!(sampleRate >= 3_000 && sampleRate <= 768_000) || !channels.length || !Number.isFinite(timestamp))
      throw new Error('corrompido');
    let mono = downmix(channels);
    if (sampleRate !== this.rate) {
      if (this.resampler) yield* this.blocks(this.resampler.flush());
      this.rate = sampleRate;
      this.resampler = new Resampler(sampleRate, this.outRate);
    }
    // O que vem antes do zero é o enchimento do codificador.
    if (timestamp < 0) mono = mono.subarray(Math.min(mono.length, Math.round(-timestamp * sampleRate)));
    let missing = Math.max(0, timestamp) - this.clock;
    if (this.clock + Math.max(0, missing) + mono.length / sampleRate > this.maxSeconds) throw new Error('longo');
    // Um buraco no arquivo vira silêncio, para os tempos da transcrição baterem com o original.
    if (missing > 0.1) {
      for (; missing > 0; missing -= 1) yield* this.feed(new Float32Array(Math.round(Math.min(1, missing) * sampleRate)));
    }
    yield* this.feed(mono);
  }

  /** O que ainda está no filtro e no bloco pela metade. */
  *finish(): Generator<Uint8Array> {
    if (this.resampler) yield* this.blocks(this.resampler.flush());
    this.resampler = null;
    if (this.filled) yield new Uint8Array(this.block.buffer.slice(0, this.filled * 2));
    this.filled = 0;
  }

  private *feed(mono: Float32Array): Generator<Uint8Array> {
    this.clock += mono.length / this.rate;
    yield* this.blocks(this.resampler!.push(mono));
  }

  private *blocks(pcm: Float32Array): Generator<Uint8Array> {
    for (const sample of pcm) {
      this.block[this.filled++] = Math.max(-32768, Math.min(32767, Math.round(sample * 32767) || 0));
      if (this.filled === this.block.length) {
        this.filled = 0;
        yield new Uint8Array(this.block.buffer.slice(0));
      }
    }
  }
}

function downmix(channels: readonly Float32Array[]): Float32Array {
  const out = new Float32Array(channels[0]!.length);
  for (const channel of channels) for (let i = 0; i < out.length; i++) out[i]! += (channel[i] ?? 0) / channels.length;
  return out;
}
