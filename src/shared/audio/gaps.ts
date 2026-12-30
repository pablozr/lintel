/**
 * Os saltos de tempo entre pacotes (ADR-0046). O `AudioDecoder` do Chromium os ignora: o carimbo do que
 * ele devolve é o do primeiro pacote mais o que já saiu. O salto só aparece nos tempos dos pacotes.
 */

/** Menor salto que conta. Abaixo disso é arredondamento do contêiner. */
const MIN_GAP = 0.1;

export interface PacketTime {
  timestamp: number;
  duration: number;
}

export class GapClock {
  private shift = 0;
  private previous: PacketTime | null = null;
  private next: PacketTime | null = null;
  private started = false;

  constructor(private readonly packets: AsyncIterator<PacketTime>) {}

  /**
   * O instante real de um pedaço decodificado. A duração de referência é a dele, e não a do pacote:
   * no webm, a do pacote vai até o próximo e esconde o salto.
   */
  async correct(timestamp: number, duration: number): Promise<number> {
    if (!this.started) {
      this.started = true;
      this.previous = await this.pull();
      this.next = await this.pull();
    }
    while (this.previous && this.next && this.previous.timestamp + duration / 2 < timestamp + this.shift) {
      const gap = this.next.timestamp - this.previous.timestamp - duration;
      if (gap > MIN_GAP) this.shift += gap;
      this.previous = this.next;
      this.next = await this.pull();
    }
    return timestamp + this.shift;
  }

  private async pull(): Promise<PacketTime | null> {
    const { value, done } = await this.packets.next();
    return done ? null : value;
  }
}

type Read = (start: number, end: number) => Promise<Uint8Array>;

/** Blocos da leitura das páginas: uma por uma seria um pedido ao main por segundo de áudio. */
const WINDOW = 1024 * 1024;

/** A posição e quantos pacotes terminam em cada página do fluxo de áudio de um ogg. */
async function* oggPages(read: Read, size: number): AsyncGenerator<{ granule: number; packets: number; header: boolean }> {
  let buffer: Uint8Array = new Uint8Array();
  let start = 0;
  const bytes = async (at: number, length: number) => {
    if (at < start || at + length > start + buffer.length) {
      start = at;
      buffer = await read(at, Math.min(size, at + WINDOW));
    }
    return buffer.subarray(at - start, at - start + length);
  };
  let serial: number | null = null;
  for (let at = 0; at + 27 <= size;) {
    const head = await bytes(at, 27);
    if (String.fromCharCode(...head.subarray(0, 4)) !== 'OggS') return;
    const view = new DataView(head.buffer, head.byteOffset, head.byteLength);
    const granule = Number(view.getBigInt64(6, true));
    const stream = view.getUint32(14, true);
    const lacing = (await bytes(at + 27, head[26]!)).slice();
    const body = at + 27 + lacing.length;
    let audio = false;
    if (serial === null) {
      const magic = String.fromCharCode(...(await bytes(body, Math.min(8, size - body))));
      audio = magic.startsWith('OpusHead') || magic.startsWith('\x01vorbis');
      if (audio) serial = stream;
    }
    if (stream === serial) yield { granule, packets: lacing.filter((value) => value < 255).length, header: audio };
    at = body + lacing.reduce((total, value) => total + value, 0);
  }
}

/**
 * Os pacotes de um ogg com os saltos nos tempos. A mediabunny os soma pelas durações: o salto só está
 * na posição (granule) de cada página. `rate` é a unidade dela: 48 kHz no Opus, a taxa do áudio no Vorbis.
 */
export async function* oggPacketTimes(
  packets: AsyncIterator<PacketTime>,
  read: Read,
  size: number,
  codec: string,
  rate: number,
): AsyncGenerator<PacketTime> {
  // Os pacotes de cabeçalho não são áudio e não saem do `packets`.
  let headers = codec === 'vorbis' ? 3 : 2;
  let previous: number | null = null;
  let shift = 0;
  for await (const page of oggPages(read, size)) {
    const skipped = Math.min(headers, page.packets);
    headers -= skipped;
    const group: PacketTime[] = [];
    for (let i = skipped; i < page.packets; i++) {
      const { value, done } = await packets.next();
      if (done) break;
      group.push(value);
    }
    if (!group.length || page.granule < 0) continue;
    // A primeira página de áudio diz onde o fluxo começa, e a última pode cortar o fim.
    if (previous !== null) {
      const gap = (page.granule - previous) / rate - group.reduce((total, packet) => total + packet.duration, 0);
      if (gap > MIN_GAP) shift += gap;
    }
    previous = page.granule;
    for (const { timestamp, duration } of group) yield { timestamp: timestamp + shift, duration };
  }
}
