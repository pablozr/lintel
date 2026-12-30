import { describe, expect, it } from 'vitest';
import { GapClock, oggPacketTimes, type PacketTime } from './gaps';

async function* list(times: PacketTime[]) {
  yield* times;
}

/** Pacotes de 20 ms nos instantes pedidos; a duração deles é a do webm, que vai até o próximo. */
const packets = (timestamps: number[]) => timestamps.map((timestamp, i) => ({ timestamp, duration: (timestamps[i + 1] ?? timestamp + 0.02) - timestamp }));

/** O decodificador real: conta só o que saiu, e não vê o salto. */
async function corrected(times: PacketTime[]): Promise<number[]> {
  const clock = new GapClock(list(times));
  const out: number[] = [];
  for (let i = 0; i < times.length; i++) out.push(Math.round((await clock.correct(times[0]!.timestamp + i * 0.02, 0.02)) * 1000) / 1000);
  return out;
}

describe('saltos de tempo', () => {
  it('devolve a cada pedaço o instante do pacote dele', async () => {
    const times = [0, 0.02, 0.5, 0.52, 5, 5.02];
    expect(await corrected(packets(times))).toEqual(times);
  });

  it('não cria salto com o arredondamento do contêiner', async () => {
    expect(await corrected(packets([0, 0.021, 0.04, 0.062, 0.08]))).toEqual([0, 0.02, 0.04, 0.06, 0.08]);
  });

  it('acompanha um arquivo que começa antes do zero', async () => {
    expect(await corrected(packets([-0.02, 0, 0.02, 3]))).toEqual([-0.02, 0, 0.02, 3]);
  });

  /** Uma página de ogg de um fluxo só. */
  function page(granule: number, segments: number[], body = new Uint8Array(segments.reduce((a, b) => a + b, 0))): Uint8Array {
    const out = new Uint8Array(27 + segments.length + body.length);
    out.set([...'OggS'].map((c) => c.charCodeAt(0)));
    new DataView(out.buffer).setBigInt64(6, BigInt(granule), true);
    out[26] = segments.length;
    out.set(segments, 27);
    out.set(body, 27 + segments.length);
    return out;
  }

  it('tira o salto de um ogg das posições das páginas', async () => {
    const head = new Uint8Array(19);
    head.set([...'OpusHead'].map((c) => c.charCodeAt(0)));
    // Dois cabeçalhos e páginas de um pacote de 20 ms (960 em 48 kHz), com 2 s a mais antes da terceira.
    const file = Uint8Array.from(
      [page(0, [19], head), page(0, [10]), page(960, [5]), page(1920, [5]), page(1920 + 960 + 96_000, [5])].flatMap((p) => [...p]),
    );
    const times = [0, 0.02, 0.04].map((timestamp) => ({ timestamp, duration: 0.02 }));
    const out: number[] = [];
    for await (const { timestamp } of oggPacketTimes(list(times), async (a, b) => file.slice(a, b), file.length, 'opus', 48_000))
      out.push(Math.round(timestamp * 1000) / 1000);
    expect(out).toEqual([0, 0.02, 2.04]);
  });
});
