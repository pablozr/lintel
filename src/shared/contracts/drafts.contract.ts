import type { TranscriptSpeaker } from './meetings.contract';

/** A correção de uma fala que ainda não foi salva: volta se o app cair ou o Windows desligar. */
export const draftsChannels = {
  list: 'drafts:list',
  keep: 'drafts:keep',
  drop: 'drafts:drop',
} as const;

export interface LineDraft {
  /** Um por vez que o editor abre, sorteado pela tela. */
  id: string;
  projectId: string;
  meetingId: string;
  /** A fala como estava ao abrir o editor: é por ela que o texto volta ao lugar, e não pela posição na lista. */
  from: { start: number; end: number; text: string; speaker: TranscriptSpeaker };
  text: string;
  speaker: TranscriptSpeaker;
}

export interface DraftsApi {
  /** Os que sobraram. Apaga os de reunião ou projeto que não existem mais. */
  list(): Promise<LineDraft[]>;
  keep(draft: LineDraft): Promise<void>;
  drop(id: string): Promise<void>;
}
