import { existsSync } from 'node:fs';
import { mkdir, open, readdir, readFile, rm, stat, writeFile, type FileHandle } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { parse, stringify } from 'yaml';
import type { Track } from '../../../../shared/contracts';
import { meetingFiles, type CaptureEntry, type MeetingMeta } from '../domain/meeting';
import { dataBytesFromFileSize, headerDataBytes, WAV_HEADER_BYTES, wavHeader } from '../domain/wav';
import type { MeetingFiles, TrackWriter } from '../ports';

// O git pode repor outra ficha do mesmo tamanho e com a mesma data de modificação.
// Inclui a identidade do arquivo e a hora da mudança de metadados (inclusive ao repor o mtime).
async function stamp(dir: string): Promise<string | null> {
  try {
    const info = await stat(join(dir, meetingFiles.meta), { bigint: true });
    if (!info.isFile() || !info.ino || !info.ctimeNs) return null;
    return [info.dev, info.ino, info.birthtimeNs, info.ctimeNs, info.mtimeNs, info.size].join('/');
  } catch {
    return null;
  }
}

const TRACKS: Track[] = ['mic', 'sistema'];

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
  constructor(private readonly recoveryPath?: string) {}

  async recoveryReader() {
    const path = this.recoveryPath;
    let previous: Record<string, unknown> = {};
    if (path) {
      try {
        previous = JSON.parse(await readFile(path, 'utf8')) ?? {};
      } catch {
        // índice ausente ou truncado: a pasta continua sendo a fonte da verdade.
      }
    }
    const finished = new Map<string, string>();
    return {
      read: async (dir: string) => {
        const before = path ? await stamp(dir) : null;
        if (before && previous[dir] === before) {
          finished.set(dir, before);
          return null;
        }
        const meta = await this.readMeta(dir);
        // Nunca associar a leitura de uma ficha à assinatura de uma substituta.
        if (before && meta?.endedAt && before === (await stamp(dir))) finished.set(dir, before);
        return meta;
      },
      save: async () => {
        if (path) await writeFile(path, JSON.stringify(Object.fromEntries(finished))).catch(() => {});
      },
    };
  }

  async folders(meetingsDir: string): Promise<string[]> {
    if (!existsSync(meetingsDir)) return [];
    const entries = await readdir(meetingsDir, { withFileTypes: true });
    return entries.filter((e) => e.isDirectory() && !e.name.startsWith('.')).map((e) => e.name);
  }

  async readMeta(dir: string): Promise<MeetingMeta | null> {
    try {
      const parsed = parse(await readFile(join(dir, meetingFiles.meta), 'utf8')) as Partial<MeetingMeta> | null;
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
      };
    } catch {
      return null;
    }
  }

  async writeMeta(dir: string, meta: MeetingMeta): Promise<void> {
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, meetingFiles.meta), stringify(meta));
  }

  async openTrack(path: string): Promise<TrackWriter> {
    await mkdir(dirname(path), { recursive: true });
    const handle = await open(path, 'w+');
    await handle.write(wavHeader(0), 0, WAV_HEADER_BYTES, 0);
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
      if (/\.(wav|mp3|m4a|ogg|opus|flac|webm)$/i.test(name) && (await stat(join(dir, name))).isFile())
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
      await this.handle.sync();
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
