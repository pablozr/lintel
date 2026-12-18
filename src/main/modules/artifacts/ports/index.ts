import type { MeetingSegments } from '../domain/requirements';

/** Os arquivos do projeto que os artefatos leem e geram, por caminho relativo à pasta dele. */
export interface ArtifactFiles {
  read(dir: string, path: string): Promise<string | null>;
  write(dir: string, path: string, text: string): Promise<void>;
  /** As falas de cada reunião do projeto que tem transcrição. */
  meetingSegments(dir: string): Promise<MeetingSegments>;
}

export interface ArtifactsDeps {
  files: ArtifactFiles;
}
