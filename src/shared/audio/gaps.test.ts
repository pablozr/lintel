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

  it('segue o silêncio do microfone, em que o codec manda um pacote a cada 0,4 s', async () => {
    const times = Array.from({ length: 200 }, (_, i) => i * 0.4);
    const out = await corrected(packets(times));
    out.forEach((time, i) => expect(time).toBeCloseTo(times[i]!, 3));
  });

  it('não acumula desvio em uma hora de tempos arredondados em milissegundos', async () => {
    // 1024 amostras em 44,1 kHz: o webm grava 0, 23, 46, 70 ms...
    const step = 1024 / 44_100;
    const times = Array.from({ length: 155_000 }, (_, i) => ({ timestamp: Math.round(i * step * 1000) / 1000, duration: 0.023 }));
    const clock = new GapClock(list(times));
    let last = 0;
    for (let i = 0; i < times.length; i++) last = await clock.correct(i * step, step);
    expect(last).toBeCloseTo((times.length - 1) * step, 6);
  });

  it('não acumula desvio em três horas de tempos arredondados e tremidos', async () => {
    const step = 1024 / 44_100;
    // Até 20 ms para cada lado, sem padrão que se anule de um pacote para o outro.
    const jitter = (i: number) => (((i * 7919) % 401) - 200) / 10_000;
    const times = Array.from({ length: Math.ceil((3 * 3600) / step) }, (_, i) => ({ timestamp: Math.round((i * step + jitter(i)) * 1000) / 1000, duration: step }));
    const clock = new GapClock(list(times));
    let worst = 0;
    for (let i = 0; i < times.length; i++) worst = Math.max(worst, Math.abs((await clock.correct(i * step, step)) - i * step));
    expect(worst).toBe(0);
  });

  it('não cria silêncio com tempo repetido ou fora de ordem', async () => {
    expect(await corrected(packets([0, 0.02, 0.02, 0.08, 0.06, 0.1]))).toEqual([0, 0.02, 0.04, 0.06, 0.08, 0.1]);
  });

  it('saltos curtos de um ogg, um por página, também se somam', async () => {
    const head = new Uint8Array(19);
    head.set([...'OpusHead'].map((c) => c.charCodeAt(0)));
    const second = Array.from({ length: 50 }, () => 5);
    // 60 páginas de 1 s, cada uma com 80 ms perdidos: a última começa 4,72 s depois do que a soma diz.
    const pages = Array.from({ length: 60 }, (_, i) => page((i + 1) * 48_000 + i * 3_840, second));
    const file = Uint8Array.from([page(0, [19], head), page(0, [10]), ...pages].flatMap((p) => [...p]));
    const times = Array.from({ length: 3000 }, (_, i) => ({ timestamp: i * 0.02, duration: 0.02 }));
    let last = 0;
    for await (const { timestamp } of oggPacketTimes(list(times), async (a, b) => file.slice(a, b), file.length, 'opus', 48_000)) last = timestamp;
    expect(Math.abs(last - (59.98 + 59 * 0.08))).toBeLessThanOrEqual(0.2);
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

  it('o último bloco, mais curto que os outros, não ganha silêncio antes', async () => {
    // flac de 16 kHz com blocos de 4096 amostras: 0,256 s, e o último com o que sobrou.
    const step = 4096 / 16_000;
    const blocks = [step, step, step, 0.05].map((duration, i) => ({ timestamp: i * step, duration }));
    const clock = new GapClock(list(blocks));
    const out: number[] = [];
    for (const { timestamp, duration } of blocks) out.push(await clock.correct(timestamp, duration));
    expect(out).toEqual(blocks.map(({ timestamp }) => timestamp));
  });

  it('muitos saltos curtos não atrasam o áudio nem tiram um salto grande do lugar', async () => {
    // 80 ms a mais a cada 2 s (pacotes perdidos) e, em 40 s, um salto de 10 s.
    const times = Array.from({ length: 3000 }, (_, i) => i * 0.02 + Math.floor(i / 100) * 0.08 + (i >= 2000 ? 10 : 0));
    const out = await corrected(packets(times));
    expect(Math.max(...out.map((time, i) => Math.abs(time - times[i]!)))).toBeLessThanOrEqual(0.2);
  });

  it('uma página de ogg sem posição não vira silêncio na seguinte', async () => {
    const head = new Uint8Array(19);
    head.set([...'OpusHead'].map((c) => c.charCodeAt(0)));
    const second = Array.from({ length: 50 }, () => 5);
    const file = Uint8Array.from(
      [page(0, [19], head), page(0, [10]), page(48_000, second), page(-1, second), page(144_000, second)].flatMap((p) => [...p]),
    );
    const times = Array.from({ length: 150 }, (_, i) => ({ timestamp: i * 0.02, duration: 0.02 }));
    let last = 0;
    for await (const { timestamp } of oggPacketTimes(list(times), async (a, b) => file.slice(a, b), file.length, 'opus', 48_000)) last = timestamp;
    expect(last).toBeCloseTo(2.98, 3);
  });

  /** Páginas de 1 s com a posição deslocada; devolve o silêncio que sobra no fim. */
  async function silence(offsets: number[]): Promise<number> {
    const head = new Uint8Array(19);
    head.set([...'OpusHead'].map((c) => c.charCodeAt(0)));
    const second = Array.from({ length: 50 }, () => 5);
    const pages = offsets.map((offset, i) => page(Math.round((i + 1 + offset) * 48_000), second));
    const file = Uint8Array.from([page(0, [19], head), page(0, [10]), ...pages].flatMap((p) => [...p]));
    const times = Array.from({ length: offsets.length * 50 }, (_, i) => ({ timestamp: i * 0.02, duration: 0.02 }));
    let last = 0;
    for await (const { timestamp } of oggPacketTimes(list(times), async (a, b) => file.slice(a, b), file.length, 'opus', 48_000)) last = timestamp;
    return last - times.at(-1)!.timestamp;
  }

  it('posição de ogg que oscila não cria silêncio a cada volta', async () => {
    const wave = [0, 0.08, 0.16, 0.24, 0.16, 0.08];
    expect(await silence(Array.from({ length: 300 }, (_, i) => wave[i % 6]!))).toBeLessThanOrEqual(0.24);
  });

  it('posição de ogg que recomeça não esconde o salto seguinte', async () => {
    expect(await silence(Array.from({ length: 20 }, (_, i) => (i < 5 ? 0 : i < 10 ? -5 : -4.85)))).toBeCloseTo(0.15, 2);
  });

  it('ogg que atrasa um pouco a cada página não esconde um silêncio de verdade', async () => {
    const drift = Array.from({ length: 3000 }, (_, i) => -0.001 * i + (i < 2990 ? 0 : 3));
    expect(await silence(drift)).toBeGreaterThan(1.9);
  });
});
