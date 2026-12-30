import { readFile, realpath, stat } from 'node:fs/promises';
import { isAbsolute, join, relative, sep } from 'node:path';
import { parse } from 'yaml';
import { FsMeetingFiles, MEETINGS_FOLDER, quotableSegments, transcriptFiles } from '../../meetings';
import { parseProjectMeta, type ProjectMeta } from '../../projects';
import type { MeetingContent, ProjectContent } from '../ports';

/** Uma transcrição de um dia inteiro fica bem abaixo disto. */
const MAX_FILE_BYTES = 20 * 1024 * 1024;

/** Lê a pasta do projeto sem gravar nada e sem sair dela, mesmo por um link. */
export class FsProjectContent implements ProjectContent {
  private readonly ignored = new Set<string>();
  private readonly meetingFiles = new FsMeetingFiles();

  constructor(private readonly dir: string) {}

  get warnings(): string[] {
    return [...this.ignored];
  }

  async meta(): Promise<ProjectMeta | null> {
    const source = await this.file('projeto.yaml');
    return source === null ? null : parseProjectMeta(source);
  }

  async file(path: string): Promise<string | null> {
    const real = await this.inside(join(this.dir, path));
    return real === null ? null : readFile(real, 'utf8');
  }

  async meetings(): Promise<MeetingContent[]> {
    const root = join(this.dir, MEETINGS_FOLDER);
    const found: MeetingContent[] = [];
    for (const id of await this.meetingFiles.folders(root)) {
      const json = await this.file(join(MEETINGS_FOLDER, id, transcriptFiles.json));
      if (json === null) continue;
      const segments = quotableSegments(json);
      if (!segments) {
        this.ignored.add('Há uma transcrição estragada, que ficou de fora.');
        continue;
      }
      found.push({ id, date: await this.date(id), segments });
    }
    return found;
  }

  private async date(meeting: string): Promise<string> {
    try {
      const yaml = await this.file(join(MEETINGS_FOLDER, meeting, 'meta.yaml'));
      const started = new Date(String((parse(yaml ?? '') as { startedAt?: unknown } | null)?.startedAt ?? ''));
      const pad = (n: number) => String(n).padStart(2, '0');
      return Number.isNaN(started.getTime()) ? '' : `${started.getFullYear()}-${pad(started.getMonth() + 1)}-${pad(started.getDate())}`;
    } catch {
      this.ignored.add('Há uma ficha de reunião estragada: a data dela ficou de fora.');
      return '';
    }
  }

  /** O caminho real do arquivo, ou null se ele não existe, não é arquivo ou aponta para fora do projeto. */
  private async inside(path: string): Promise<string | null> {
    let real: string;
    try {
      real = await realpath(path);
    } catch (error) {
      if (['ENOENT', 'ENOTDIR'].includes((error as NodeJS.ErrnoException).code ?? '')) return null;
      throw error;
    }
    const from = relative(await realpath(this.dir), real);
    if (from === '..' || from.startsWith(`..${sep}`) || isAbsolute(from)) {
      this.ignored.add('Um arquivo do projeto aponta para fora dele e foi ignorado.');
      return null;
    }
    const info = await stat(real);
    if (!info.isFile()) return null;
    if (info.size > MAX_FILE_BYTES) {
      this.ignored.add('Um arquivo grande demais ficou de fora.');
      return null;
    }
    return real;
  }
}
