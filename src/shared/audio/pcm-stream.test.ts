import { describe, expect, it } from 'vitest';
import { PcmStream } from './pcm-stream';

const RATE = 16_000;

const tone = (rate: number, seconds: number, hz = 997, amplitude = 0.5, from = 0) =>
  Float32Array.from({ length: Math.round(rate * seconds) }, (_, i) => amplitude * Math.sin((2 * Math.PI * hz * (i + from)) / rate));

/** Junta os pedaços de volta em amostras. */
function samples(blocks: Uint8Array[]): Int16Array {
  const out = new Int16Array(blocks.reduce((n, b) => n + b.byteLength / 2, 0));
  let at = 0;
  for (const block of blocks) {
    out.set(new Int16Array(block.slice().buffer), at);
    at += block.byteLength / 2;
  }
  return out;
}

/** Entrega `channels` em fatias de `size` amostras, como o decodificador faz. */
function convert(channels: Float32Array[], rate: number, size = 1024, maxSeconds = 3600): Int16Array {
  const stream = new PcmStream(RATE, maxSeconds);
  const blocks: Uint8Array[] = [];
  const length = channels[0]!.length;
  for (let i = 0; i < length; i += size)
    blocks.push(...stream.push(channels.map((c) => c.subarray(i, i + size)), rate, i / rate));
  blocks.push(...stream.finish());
  return samples(blocks);
}

/** O maior erro contra o tom esperado, longe das bordas. */
function error(out: Int16Array, hz: number, amplitude: number): number {
  let worst = 0;
  for (let i = 100; i < out.length - 100; i++)
    worst = Math.max(worst, Math.abs(out[i]! / 32767 - amplitude * Math.sin((2 * Math.PI * hz * i) / RATE)));
  return worst;
}

describe('PCM em fluxo do áudio importado', () => {
  it.each([8_000, 16_000, 22_050, 44_100, 48_000, 96_000])('converte %i Hz sem mudar o tom nem a duração', (rate) => {
    const out = convert([tone(rate, 2)], rate);
    expect(out.length).toBe(2 * RATE);
    expect(error(out, 997, 0.5)).toBeLessThan(0.01);
  });

  it('não depende de como a entrada é fatiada', () => {
    const input = [tone(44_100, 1)];
    expect(convert(input, 44_100, 7)).toEqual(convert(input, 44_100, 44_100));
  });

  it('mistura os canais pela média, sem estourar', () => {
    const out = convert([tone(48_000, 1, 997, 1), tone(48_000, 1, 997, 1)], 48_000);
    expect(error(out, 997, 1)).toBeLessThan(0.02);
    const half = convert([tone(48_000, 1, 997, 0.5), new Float32Array(48_000)], 48_000);
    expect(error(half, 997, 0.25)).toBeLessThan(0.01);
  });

  it('corta no limite o que passa de 1,0', () => {
    const out = convert([new Float32Array(RATE).fill(1.7)], RATE);
    expect(out[RATE / 2]).toBe(32767);
    expect(Math.min(...convert([new Float32Array(RATE).fill(-1.7)], RATE).subarray(100, -100))).toBe(-32768);
  });

  it('descarta o que vem antes do zero e preenche buracos com silêncio', () => {
    const stream = new PcmStream(RATE, 3600);
    const one = new Float32Array(RATE).fill(0.5);
    const blocks = [...stream.push([one], RATE, -0.5), ...stream.push([one], RATE, 2.5), ...stream.finish()];
    const out = samples(blocks);
    // Meio segundo de som, dois de silêncio até 2,5 s, mais um de som.
    expect(out.length).toBe(3.5 * RATE);
    expect(out[RATE]).toBe(0);
    expect(out[3 * RATE]).toBeGreaterThan(16_000);
  });

  it('segue certo quando a taxa muda no meio', () => {
    const stream = new PcmStream(RATE, 3600);
    const blocks = [...stream.push([tone(48_000, 1)], 48_000, 0), ...stream.push([tone(44_100, 1)], 44_100, 1), ...stream.finish()];
    expect(samples(blocks).length).toBe(2 * RATE);
  });

  it('entrega em blocos de no máximo um segundo', () => {
    const stream = new PcmStream(RATE, 3600);
    const blocks = [...stream.push([tone(RATE, 3.5)], RATE, 0), ...stream.finish()];
    expect(blocks.map((b) => b.byteLength)).toEqual([32_000, 32_000, 32_000, 16_000]);
  });

  it('recusa um arquivo que passa da duração máxima, mesmo que o salto venha do carimbo de tempo', () => {
    expect(() => [...new PcmStream(RATE, 10).push([tone(RATE, 11)], RATE, 0)]).toThrow('longo');
    expect(() => [...new PcmStream(RATE, 10).push([tone(RATE, 1)], RATE, 1e9)]).toThrow('longo');
  });

  it.each([0, -1, Number.NaN, 2_000_000])('recusa a taxa %s', (rate) => {
    expect(() => [...new PcmStream(RATE, 10).push([new Float32Array(10)], rate, 0)]).toThrow('corrompido');
  });

  it('sem amostras não sai nada', () => {
    expect([...new PcmStream(RATE, 10).finish()]).toEqual([]);
  });
});
