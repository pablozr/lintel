/** A busca nas falas de todas as reuniões, de todos os projetos. */
export const searchChannels = {
  meetings: 'search:meetings',
} as const;

export interface SearchInput {
  /** O que foi digitado. É dado: nada nele vira operador de busca. */
  text: string;
  /** O nome que a tela mostra, como em `SearchResult.speakers`. */
  speaker: string | null;
  /** Dias locais `aaaa-mm-dd`, os dois incluídos, pela data de início da reunião. */
  from: string | null;
  to: string | null;
}

export interface SearchHit {
  projectId: string;
  projectName: string;
  archived: boolean;
  meetingId: string;
  startedAt: string;
  speaker: string;
  /** Segundos desde o começo da reunião. */
  start: number;
  text: string;
  /** O pedaço da fala em volta das palavras achadas. */
  excerpt: string;
}

export interface SearchResult {
  /** A reunião mais recente antes. */
  hits: SearchHit[];
  /** Há mais falas do que as devolvidas. */
  more: boolean;
  /** Todos os falantes indexados, para o filtro. */
  speakers: string[];
}

export interface SearchApi {
  /** Sem palavra e sem filtro não devolve falas, só os falantes. */
  meetings(input: SearchInput): Promise<SearchResult>;
}
