/**
 * Os saltos de tempo entre pacotes (ADR-0046). O `AudioDecoder` do Chromium os ignora: o carimbo do que
 * ele devolve é o do primeiro pacote mais o que já saiu. O salto só aparece nos tempos dos pacotes.
 */

/** Menor atraso que se repõe. Abaixo disso é arredondamento do contêiner. */
const MIN_GAP = 0.1;
/** Uma posição de ogg que volta mais que isto, em segundos, é outra contagem, e não tremido. */
const RESTART = 1;

export interface PacketTime {
  timestamp: number;
  duration: number;
}

export class GapClock {
  private shift = 0;
  private packet: PacketTime | null = null;
  private started = false;

  constructor(private readonly packets: AsyncIterator<PacketTime>) {}

  /**
   * O instante real de um pedaço decodificado: compara o tempo do pacote dele com o que já foi entregue.
   * O decodificador devolve um pedaço por pacote, na ordem. A comparação é com o total, e não entre
   * vizinhos: saltos curtos se somam até passar de `MIN_GAP`, e o arredondamento e o tremido de cada
   * tempo não se acumulam. A duração do pedaço não entra na conta: o último costuma ser mais curto.
   */
  async correct(timestamp: number, duration: number): Promise<number> {
    if (!this.started || this.packet) this.packet = await this.pull();
    this.started = true;
    // Um pacote que não deu pedaço nenhum (o primeiro do vorbis) fica para trás e é pulado.
    while (this.packet && this.packet.timestamp + duration / 2 < timestamp + this.shift - MIN_GAP) this.packet = await this.pull();
    const late = this.packet ? this.packet.timestamp - (timestamp + this.shift) : 0;
    if (late > MIN_GAP) this.shift += late;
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
  // Saltos ainda menores que `MIN_GAP`: somam-se de uma página para a outra.
  let pending = 0;
  // O que saiu em páginas sem posição: a próxima posição também o conta.
  let unplaced = 0;
  for await (const page of oggPages(read, size)) {
    const skipped = Math.min(headers, page.packets);
    headers -= skipped;
    const group: PacketTime[] = [];
    for (let i = skipped; i < page.packets; i++) {
      const { value, done } = await packets.next();
      if (done) break;
      group.push(value);
    }
    if (!group.length) continue;
    const length = group.reduce((total, packet) => total + packet.duration, 0);
    if (page.granule < 0) unplaced += length;
    else {
      // A primeira página de áudio diz onde o fluxo começa, e a última pode cortar o fim.
      if (previous !== null) {
        const step = (page.granule - previous) / rate - unplaced - length;
        // O recuo pequeno desconta do avanço seguinte; o de uma contagem nova não pode esconder os saltos dela.
        pending = step < -RESTART ? 0 : Math.max(-RESTART, pending + step);
        if (pending > MIN_GAP) {
          shift += pending;
          pending = 0;
        }
      }
      previous = page.granule;
      unplaced = 0;
    }
    for (const { timestamp, duration } of group) yield { timestamp: timestamp + shift, duration };
  }
}
