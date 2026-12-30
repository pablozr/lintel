import { open } from 'node:fs/promises';

/** Blocos lidos antes de desistir: um arquivo hostil pode ter milhões de blocos vazios. */
const MAX_CHUNKS = 1000;

/**
 * True se o WAV declara mais áudio do que o arquivo tem: ele foi cortado, e o que sobrou importa sem
 * erro nenhum. Tamanho 0 ou 0xFFFFFFFF é de WAV gravado em streaming, que não sabe o tamanho ao
 * começar; o RF64 (`RF64` no lugar de `RIFF`) o guarda em outro bloco. Nenhum dos três é corte.
 */
export async function wavTruncated(path: string): Promise<boolean> {
  const file = await open(path, 'r');
  try {
    const { size } = await file.stat();
    const header = Buffer.alloc(12);
    const read = async (length: number, at: number) => (await file.read(header, 0, length, at)).bytesRead === length;
    if (!(await read(12, 0)) || header.toString('latin1', 0, 4) !== 'RIFF' || header.toString('latin1', 8, 12) !== 'WAVE') return false;
    for (let at = 12, chunks = 0; chunks < MAX_CHUNKS && (await read(8, at)); chunks++) {
      const declared = header.readUInt32LE(4);
      if (header.toString('latin1', 0, 4) === 'data') return declared !== 0 && declared !== 0xffffffff && at + 8 + declared > size;
      // Bloco de tamanho ímpar tem um byte de enchimento.
      at += 8 + declared + (declared % 2);
    }
    return false;
  } finally {
    await file.close();
  }
}
