import { randomUUID } from 'node:crypto';
import { constants, existsSync } from 'node:fs';
import { mkdir, open, readdir, readFile, realpath, rename, rm, stat, statfs, truncate, writeFile, type FileHandle } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { parse, stringify } from 'yaml';
import type { Track } from '../../../../shared/contracts';
import { unlocked } from '../../../platform/fs';
import { meetingFiles, type CaptureEntry, type MeetingMeta } from '../domain/meeting';
import { dataBytesFromFileSize, headerDataBytes, WAV_HEADER_BYTES, wavHeader } from '../domain/wav';
import type { MeetingFiles, TrackWriter } from '../ports';

const TRACKS: Track[] = ['mic', 'sistema'];
const TEMP_SUFFIX = '.lintel-tmp';

// Só dispensa o parser para a ficha inteira no formato simples de stopRecording.
// Comentários, blocos, aspas e campos extras seguem pelo YAML normal.
const finishedMeta = new RegExp([
  /^id: \d{4}-\d\d-\d\d-\d{4}(?:-\d+)?/,
  /mode: (?:online|presencial|hibrida)/,
  /headphones: (?:true|false)/,
  /micLabel: (?:[\p{L}\d][\p{L}\d ._()+,-]*|"")/u,
  /startedAt: \d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z/,
  /endedAt: \d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z/,
  /durationSec: \d+(?:\.\d+)?/,
  /interrupted: (?:true|false)\r?\n$/,
].map((line) => line.source).join('\\r?\\n'), 'u');

/** Um texto que acaba no meio de uma data foi cortado, mesmo que o YAML ainda se leia. */
const cutDate = /^(?:startedAt|endedAt): \d[\dT:.-]*$(?![\s\S])/m;

/**
 * As três últimas linhas inteiras, no fim do texto. A escrita direta que parou no meio nunca as deixa assim: a ficha
 * encerrada é mais comprida que a aberta, e o resto da antiga não cai no começo de uma linha.
 */
const wholeEnd = /^endedAt: (?:null|\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z)\r?\ndurationSec: \d+(?:\.\d+)?\r?\ninterrupted: (?:true|false)(?:\r?\n)?$(?![\s\S])/m;

/**
 * A escrita direta de `writeMeta` que parou no meio deixa o começo da ficha nova e, depois dele, o que sobrou da que
 * estava lá, ainda sem o fim. Muitas vezes isso se lê como YAML, e só a cópia completa mostra que não é a ficha.
 */
function cutFrom(copy: string, text: string): boolean {
  const before = copy.replace(/^endedAt: .*\ndurationSec: .*\ninterrupted: .*$/m, 'endedAt: null\ndurationSec: 0\ninterrupted: false');
  // Sem a última quebra de linha não falta nada.
  if (text.trimEnd() === copy.trimEnd() || text === before) return false;
  let same = 0;
  while (same < text.length && text[same] === copy[same]) same++;
  const rest = text.slice(same);
  return !rest || rest === before.slice(same);
}

/** O `speakers` do `meta.yaml` é escrito à mão: só entra o número inteiro e positivo de cada trilha. */
function speakerCounts(value: unknown): Pick<MeetingMeta, 'speakers'> {
  if (!value || typeof value !== 'object') return {};
  const counts: Partial<Record<Track, number>> = {};
  for (const track of TRACKS) {
    const n = (value as Record<string, unknown>)[track];
    if (typeof n === 'number' && Number.isInteger(n) && n > 0) counts[track] = n;
  }
  return Object.keys(counts).length ? { speakers: counts } : {};
}

/** A ficha do texto, ou null se faltar o essencial. Lança se o YAML não se lê. */
function parseMeta(yaml: string): MeetingMeta | null {
  const parsed = parse(yaml) as Partial<MeetingMeta> | null;
  if (!parsed || typeof parsed.id !== 'string' || typeof parsed.startedAt !== 'string') return null;
  return {
    id: parsed.id,
    mode: parsed.mode ?? 'online',
    headphones: parsed.headphones ?? false,
    micLabel: parsed.micLabel ?? '',
    startedAt: parsed.startedAt,
    endedAt: parsed.endedAt ?? null,
    durationSec: parsed.durationSec ?? 0,
    interrupted: parsed.interrupted ?? false,
    ...speakerCounts(parsed.speakers),
    ...(parsed.example === true ? { example: true } : {}),
    ...(parsed.importedFrom === 'vtt' || parsed.importedFrom === 'audio' ? { importedFrom: parsed.importedFrom } : {}),
  };
}

function readable(yaml: string): MeetingMeta | null {
  try {
    return parseMeta(yaml);
  } catch {
    return null;
  }
}

/** O que se aproveita das linhas inteiras de uma ficha cortada antes da data. */
function leftovers(yaml: string): Partial<MeetingMeta> {
  let left: Record<string, unknown>;
  try {
    left = (parse(yaml) ?? {}) as Record<string, unknown>;
  } catch {
    return {};
  }
  const { id, mode, headphones, micLabel } = left;
  return {
    ...(typeof id === 'string' ? { id } : {}),
    ...(mode === 'online' || mode === 'presencial' || mode === 'hibrida' ? { mode } : {}),
    ...(typeof headphones === 'boolean' ? { headphones } : {}),
    ...(typeof micLabel === 'string' ? { micLabel } : {}),
  };
}

/** O silêncio de uma lacuna é gravado em blocos: ela pode ter minutos. */
const SILENCE = new Uint8Array(1 << 20);
/** O que o silêncio deixa livre: uns 4 min das duas trilhas, e a ficha e o banco, que usam o mesmo disco. */
const SILENCE_RESERVE = 16 << 20;

/** Uma escrita pode aceitar só parte dos bytes sem dar erro, como no fim do disco: o resto vai nas seguintes. */
async function writeAll(handle: FileHandle, data: Uint8Array, at: number): Promise<void> {
  for (let done = 0; done < data.byteLength; ) {
    const { bytesWritten } = await handle.write(data, done, data.byteLength - done, at + done);
    if (!bytesWritten) throw new Error('O disco não gravou tudo. Confira se há espaço livre.');
    done += bytesWritten;
  }
}

/** O texto inteiro num arquivo ao lado, para a troca. Se não couber no disco, não sobra nada. */
async function writeCopy(file: string, text: string): Promise<string> {
  const copy = `${file}.${randomUUID()}${TEMP_SUFFIX}`;
  try {
    await writeFile(copy, text, { flush: true });
    return copy;
  } catch (error) {
    await discard(copy);
    throw error;
  }
}

/** Põe a cópia no lugar do arquivo. Um antivírus segura o destino por instantes: 10 tentativas cobrem 900 ms. */
async function swap(copy: string, file: string): Promise<void> {
  let last: unknown;
  const attempt = () =>
    rename(copy, file).catch((error: unknown) => {
      last = error;
      throw error;
    });
  if (!(await unlocked(attempt, 10))) throw last;
}

/** Uma cópia que não sai não troca o erro que a pessoa vai ver. */
async function discard(copy: string): Promise<void> {
  await unlocked(() => rm(copy, { force: true })).catch(() => undefined);
}

/** As cópias que `writeMeta` deixou ao lado da ficha. */
async function metaCopies(dir: string): Promise<string[]> {
  const names = await readdir(dir).catch(() => []);
  return names.filter((name) => name.startsWith(`${meetingFiles.meta}.`) && name.endsWith(TEMP_SUFFIX)).map((name) => join(dir, name));
}

/** As cópias inteiras, e o erro da que não se deixou ler: presa por outro programa ou trocada de nome no meio. */
async function wholeCopies(dir: string): Promise<{ copies: { text: string; meta: MeetingMeta }[]; unread: unknown }> {
  const copies: { text: string; meta: MeetingMeta }[] = [];
  let unread: unknown = null;
  for (const path of await metaCopies(dir)) {
    const text = await readFile(path, 'utf8').catch((error: unknown) => {
      unread = error;
      return '';
    });
    // `interrupted` é a última linha que toda ficha tem: sem ela, a cópia foi cortada.
    const meta = /^interrupted: (?:true|false)\r?\n/m.test(text) ? readable(text) : null;
    if (meta) copies.push({ text, meta });
  }
  return { copies, unread };
}

/** Reuniões como pastas com `meta.yaml`, WAVs e texto (ADR-0008, ADR-0018). */
export class FsMeetingFiles implements MeetingFiles {
  async folders(meetingsDir: string): Promise<string[]> {
    if (!existsSync(meetingsDir)) return [];
    const entries = await readdir(meetingsDir, { withFileTypes: true });
    return entries.filter((e) => e.isDirectory() && !e.name.startsWith('.')).map((e) => e.name);
  }

  async readMeta(dir: string, options?: { skipFinished: boolean }): Promise<MeetingMeta | null> {
    try {
      const yaml = await readFile(join(dir, meetingFiles.meta), 'utf8');
      if (finishedMeta.test(yaml)) return options?.skipFinished ? null : parseMeta(yaml);
      if (options?.skipFinished && cutDate.test(yaml)) return null;
      if (wholeEnd.test(yaml)) return parseMeta(yaml);
      // Cortada, ela não vale para ninguém: transcrever pela duração errada perderia quase toda a reunião.
      return (await wholeCopies(dir)).copies.some((copy) => cutFrom(copy.text, yaml)) ? null : parseMeta(yaml);
    } catch {
      return null;
    }
  }

  async writeMeta(dir: string, meta: MeetingMeta): Promise<void> {
    await mkdir(dir, { recursive: true });
    const file = join(dir, meetingFiles.meta);
    const text = stringify(meta);
    // Gravada ao lado e trocada: o disco cheio ou uma queda deixariam a ficha vazia.
    const copy = await writeCopy(file, text);
    try {
      await swap(copy, file);
    } catch {
      // Preso contra a troca, ele ainda pode aceitar escrita. Abrir sem esvaziar: se esta escrita falhar, o texto
      // anterior não some antes dela. A cópia completa fica ao lado, para a recuperação.
      await writeFile(file, text, { flag: constants.O_RDWR | constants.O_CREAT, flush: true });
      await truncate(file, Buffer.byteLength(text));
    }
    // Inclui as cópias que falhas anteriores deixaram: com a ficha boa, nenhuma serve mais.
    for (const copy of await metaCopies(dir)) await rm(copy, { force: true }).catch(() => undefined);
  }

  async lostMeta(dir: string): Promise<Partial<MeetingMeta> | null> {
    const text = await readFile(join(dir, meetingFiles.meta), 'utf8').catch((error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT') return '';
      throw error;
    });
    if (finishedMeta.test(text)) return null;
    const { copies, unread } = await wholeCopies(dir);
    if (readable(text) && !cutDate.test(text) && (wholeEnd.test(text) || !copies.some((copy) => cutFrom(copy.text, text)))) return null;
    const ended = copies.find(({ meta }) => meta.endedAt);
    if (ended) return ended.meta;
    // A que está presa pode ser a completa: refazer pelo áudio agora a apagaria. Fica para a próxima abertura.
    if (unread) throw unread;
    if (copies[0]) return copies[0].meta;
    const whole = text.slice(0, text.lastIndexOf('\n') + 1);
    const beforeCut = /^interrupted:/m.test(whole) ? null : readable(whole);
    // A duração pode ter se perdido no corte: sem `endedAt`, ela e o fim saem do tamanho das trilhas.
    if (beforeCut) return { ...beforeCut, endedAt: null };
    // Ela chegou à data, que o app grava de uma vez com o resto: quem a deixou assim foi uma edição à mão.
    if (/^startedAt:/m.test(whole)) throw new Error(`A ficha ${meetingFiles.meta} não se lê e parece editada à mão. Corrija o arquivo.`);
    return leftovers(whole);
  }

  async createFolder(dir: string): Promise<boolean> {
    await mkdir(dirname(dir), { recursive: true });
    try {
      // Sem `recursive`, o `mkdir` recusa a pasta que já existe: conferir e criar é um passo só.
      await mkdir(dir);
      return true;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'EEXIST') return false;
      throw error;
    }
  }

  async openTrack(path: string): Promise<TrackWriter> {
    await mkdir(dirname(path), { recursive: true });
    const handle = await open(path, 'w+');
    try {
      await writeAll(handle, wavHeader(0), 0);
    } catch (error) {
      // Quem chamou não recebe a trilha para fechar: aberta, ela prenderia o arquivo no Windows.
      await handle.close().catch(() => undefined);
      throw error;
    }
    return new WavWriter(handle, () => this.freeBytes(dirname(path)));
  }

  async repairTrack(path: string): Promise<number | null> {
    if (!existsSync(path)) return null;
    const handle = await open(path, 'r+');
    try {
      const { size } = await handle.stat();
      const dataBytes = dataBytesFromFileSize(size);
      const current = Buffer.alloc(WAV_HEADER_BYTES);
      await handle.read(current, 0, WAV_HEADER_BYTES, 0);
      if (size < WAV_HEADER_BYTES || headerDataBytes(current) !== dataBytes) {
        await writeAll(handle, wavHeader(dataBytes), 0);
        await handle.truncate(WAV_HEADER_BYTES + dataBytes);
      }
      return dataBytes;
    } finally {
      await handle.close();
    }
  }

  async audioTracks(dir: string): Promise<Track[]> {
    const present: Track[] = [];
    for (const track of TRACKS) if (existsSync(join(dir, meetingFiles.track(track)))) present.push(track);
    return present;
  }

  async writeCapture(dir: string, entries: readonly CaptureEntry[]): Promise<void> {
    await writeFile(join(dir, meetingFiles.capture), `${JSON.stringify({ versao: 1, pedacos: entries })}\n`);
  }

  async removeFolder(dir: string): Promise<void> {
    await rm(dir, { recursive: true, force: true });
  }

  async removeFile(path: string): Promise<void> {
    const remove = () => rm(path, { force: true });
    // Preso até o fim, a última tentativa diz por quê.
    if (!(await unlocked(remove))) await remove();
  }

  async freeBytes(dir: string): Promise<number | null> {
    // A pasta da reunião ainda pode não existir: vale o disco do primeiro pai que existe.
    let at = dir;
    while (!existsSync(at) && dirname(at) !== at) at = dirname(at);
    try {
      const { bavail, bsize } = await statfs(at);
      return bavail * bsize;
    } catch {
      return null;
    }
  }

  async writeText(path: string, text: string): Promise<void> {
    await mkdir(dirname(path), { recursive: true });
    // Esvaziar não tem meio do caminho, e vale até no arquivo preso contra a troca.
    if (!text) return writeFile(path, text);
    // Trocar um link pela cópia deixaria o destino dele para trás: a troca é no arquivo de verdade.
    const file = await realpath(path).catch(() => path);
    const copy = await writeCopy(file, text);
    try {
      await swap(copy, file);
    } catch (error) {
      // Gravar por cima poderia parar no meio: melhor avisar, com o texto anterior inteiro.
      await discard(copy);
      throw error;
    }
  }

  async readText(path: string): Promise<string | null> {
    if (!existsSync(path)) return null;
    return readFile(path, 'utf8');
  }

  async exists(path: string): Promise<boolean> {
    return existsSync(path);
  }

  async deleteAudio(dir: string): Promise<void> {
    for (const name of await readdir(dir)) {
      if (/\.(wav|mp3|m4a|ogg|opus|flac|webm)(?:\.part)?$/i.test(name) && (await stat(join(dir, name))).isFile())
        await rm(join(dir, name));
    }
  }

  async readSamples(path: string, samples: number, from = 0): Promise<Int16Array> {
    const handle = await open(path, 'r');
    try {
      const available = dataBytesFromFileSize((await handle.stat()).size) - from * 2;
      const bytes = Math.max(0, Math.min(samples * 2, available));
      const out = new Int16Array(bytes / 2);
      await handle.read(new Uint8Array(out.buffer), 0, bytes, WAV_HEADER_BYTES + from * 2);
      return out;
    } finally {
      await handle.close();
    }
  }

  async trackSamples(path: string): Promise<number | null> {
    if (!existsSync(path)) return null;
    return dataBytesFromFileSize((await stat(path)).size) / 2;
  }
}

/**
 * Escreve em ordem mesmo com pedaços chegando juntos. Depois de cada pedaço, o tamanho no
 * cabeçalho é atualizado: o arquivo fica legível a qualquer momento.
 */
class WavWriter implements TrackWriter {
  dataBytes = 0;
  private headerBytes = 0;
  /** Bytes dos pedaços que o disco recusou, ainda sem silêncio no lugar deles. */
  private missing = 0;
  /** Um corte falhou: pode haver sobra depois do áudio. */
  private uncut = false;
  private queue: Promise<void> = Promise.resolve();

  constructor(
    private readonly handle: FileHandle,
    private readonly freeBytes: () => Promise<number | null>,
  ) {}

  append(pcm: Uint8Array): Promise<void> {
    return this.enqueue(async () => {
      // O áudio vale mais que a posição dele: sem espaço de sobra, a lacuna espera o próximo pedaço.
      const silence = this.missing && ((await this.freeBytes()) ?? 0) >= this.missing + SILENCE_RESERVE ? this.missing : 0;
      try {
        await this.write(pcm, silence).catch((error: unknown) => {
          if (!silence) throw error;
          return this.write(pcm, 0);
        });
      } catch (error) {
        this.missing += pcm.byteLength;
        throw error;
      }
      await this.writeHeader();
    });
  }

  /** Grava o pedaço depois de `silence` bytes de silêncio: sem eles, a trilha se adiantaria à outra (ADR-0019). */
  private async write(pcm: Uint8Array, silence: number): Promise<void> {
    const end = WAV_HEADER_BYTES + this.dataBytes;
    try {
      for (let done = 0; done < silence; done += SILENCE.byteLength) {
        await writeAll(this.handle, SILENCE.subarray(0, silence - done), end + done);
      }
      await writeAll(this.handle, pcm, end + silence);
    } catch (error) {
      await this.cut().catch(() => undefined);
      throw error;
    }
    this.dataBytes += silence + pcm.byteLength;
    this.missing -= silence;
  }

  /** O que entrou de um pedaço incompleto ficaria no fim do áudio. */
  private async cut(): Promise<void> {
    this.uncut = true;
    await this.handle.truncate(WAV_HEADER_BYTES + this.dataBytes);
    this.uncut = false;
  }

  private async writeHeader(): Promise<void> {
    await writeAll(this.handle, wavHeader(this.dataBytes), 0);
    this.headerBytes = this.dataBytes;
  }

  close(): Promise<void> {
    return this.enqueue(async () => {
      // A sobra não vale a trilha: se o corte falhar de novo, ela ainda é descarregada e fechada.
      if (this.uncut) await this.cut().catch((error: unknown) => console.error('A trilha ficou com uma sobra no fim:', error));
      try {
        // O detector de fala lê o tamanho pelo cabeçalho: atrasado, ele cortaria o fim da reunião.
        if (this.headerBytes !== this.dataBytes) await this.writeHeader();
        await this.handle.sync();
      } catch (error) {
        // A descarga que falhou é a causa: um erro ao fechar não pode escondê-la.
        await this.handle.close().catch(() => undefined);
        throw error;
      }
      await this.handle.close();
    });
  }

  private enqueue(task: () => Promise<void>): Promise<void> {
    const next = this.queue.then(task);
    // Uma falha não trava a fila: quem chamou recebe o erro, o próximo pedaço tenta de novo.
    this.queue = next.catch(() => undefined);
    return next;
  }
}
