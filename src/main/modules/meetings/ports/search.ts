import type { MeetingFiles } from '.';

export interface SearchProject {
  id: string;
  name: string;
  dir: string;
  archived: boolean;
}

export interface MeetingKey {
  projectId: string;
  meetingId: string;
}

export interface IndexedMeeting extends MeetingKey {
  /** A assinatura dos arquivos lidos: mudou, a reunião é indexada de novo. */
  signature: string;
}

export interface MeetingLines {
  /** ISO em UTC, para comparar com o período. */
  startedAt: string;
  lines: { speaker: string; startMs: number; text: string }[];
}

export interface SearchCriteria {
  /** Todas precisam aparecer na fala. Cada uma vale como começo de palavra. */
  terms: readonly string[];
  speaker: string | null;
  from: string | null;
  until: string | null;
  limit: number;
}

export interface FoundLine extends MeetingKey {
  startedAt: string;
  speaker: string;
  startMs: number;
  text: string;
}

/** O índice de texto das falas. É só um cache das pastas (ADR-0039). */
export interface SearchIndex {
  meetings(): IndexedMeeting[];
  /** Troca tudo o que havia desta reunião. */
  replace(meeting: IndexedMeeting, content: MeetingLines): void;
  remove(meeting: MeetingKey): void;
  /** Tira do disco o texto que `replace` e `remove` apagaram. Uma vez, no fim da sincronização. */
  flush(): void;
  find(criteria: SearchCriteria): FoundLine[];
  speakers(): string[];
}

export interface SearchDeps {
  files: Pick<MeetingFiles, 'folders' | 'readMeta' | 'readText'>;
  /** Muda quando a transcrição ou a ficha da reunião mudam. `null`: não há o que indexar. */
  signature(meetingDir: string): Promise<string | null>;
  index: SearchIndex;
  projects(): SearchProject[];
}
