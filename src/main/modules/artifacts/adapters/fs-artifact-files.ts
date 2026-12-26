import { existsSync, readdirSync } from 'node:fs';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { MEETINGS_FOLDER, quotableSegments, transcriptFiles } from '../../meetings';
import type { MeetingSegments, QuotedSegment } from '../domain/requirements';
import type { ArtifactFiles } from '../ports';

/** Os arquivos dos artefatos no disco do projeto. As falas vêm do `transcricao.json` de cada reunião. */
export class FsArtifactFiles implements ArtifactFiles {
  async read(dir: string, path: string): Promise<string | null> {
    try {
      return await readFile(join(dir, path), 'utf8');
    } catch {
      return null;
    }
  }

  async write(dir: string, path: string, text: string): Promise<void> {
    const file = join(dir, path);
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, text, 'utf8');
  }

  async list(dir: string, folder: string): Promise<string[]> {
    const base = join(dir, folder);
    if (!existsSync(base)) return [];
    return readdirSync(base, { withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => entry.name);
  }

  async remove(dir: string, path: string): Promise<void> {
    await rm(join(dir, path));
  }

  async meetingSegments(dir: string, names?: ReadonlySet<string>): Promise<MeetingSegments> {
    const root = join(dir, MEETINGS_FOLDER);
    const meetings = new Map<string, QuotedSegment[]>();
    if (names?.size === 0 || !existsSync(root)) return meetings;
    for (const entry of readdirSync(root, { withFileTypes: true })) {
      // O YAML só filtra nomes. O caminho sempre vem da entrada no disco.
      if (!entry.isDirectory() || (names && !names.has(entry.name))) continue;
      const text = await this.read(root, join(entry.name, transcriptFiles.json));
      const segments = text === null ? null : quotableSegments(text);
      if (segments) meetings.set(entry.name, segments);
    }
    return meetings;
  }
}
