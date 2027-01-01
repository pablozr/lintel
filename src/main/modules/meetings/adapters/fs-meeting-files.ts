import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, open, readdir, readFile, rename, rm, stat, statfs, writeFile, type FileHandle } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { parse, stringify } from 'yaml';
import type { Track } from '../../../../shared/contracts';
import { meetingFiles, type CaptureEntry, type MeetingMeta } from '../domain/meeting';
import { dataBytesFromFileSize, headerDataBytes, WAV_HEADER_BYTES, wavHeader } from '../domain/wav';
import type { MeetingFiles, TrackWriter } from '../ports';

const TRACKS: Track[] = ['mic', 'sistema'];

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
      if (options?.skipFinished && finishedMeta.test(yaml)) return null;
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
    } catch {
      return null;
    }
  }

  async writeMeta(dir: string, meta: MeetingMeta): Promise<void> {
    await mkdir(dir, { recursive: true });
    const file = join(dir, meetingFiles.meta);
    const text = stringify(meta);
    // Gravada ao lado e trocada: o disco cheio ou uma queda deixariam a ficha vazia, e a gravação fora da recuperação.
    const temp = `${file}.${randomUUID()}.lintel-tmp`;
    try {
      await writeFile(temp, text, { flush: true });
      // Outro programa pode segurar o destino no Windows. A troca falha, mas gravar direto ainda funciona.
      await rename(temp, file).catch(() => writeFile(file, text));
    } finally {
      await rm(temp, { force: true }).catch(() => undefined);
    }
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
      await handle.write(wavHeader(0), 0, WAV_HEADER_BYTES, 0);
    } catch (error) {
      // Quem chamou não recebe a trilha para fechar: aberta, ela prenderia o arquivo no Windows.
      await handle.close().catch(() => undefined);
      throw error;
    }
    return new WavWriter(handle);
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
        await handle.write(wavHeader(dataBytes), 0, WAV_HEADER_BYTES, 0);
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
    await rm(path, { force: true });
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
    await writeFile(path, text);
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
  private queue: Promise<void> = Promise.resolve();

  constructor(private readonly handle: FileHandle) {}

  append(pcm: Uint8Array): Promise<void> {
    return this.enqueue(async () => {
      await this.handle.write(pcm, 0, pcm.byteLength, WAV_HEADER_BYTES + this.dataBytes);
      this.dataBytes += pcm.byteLength;
      await this.handle.write(wavHeader(this.dataBytes), 0, WAV_HEADER_BYTES, 0);
    });
  }

  close(): Promise<void> {
    return this.enqueue(async () => {
      try {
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
