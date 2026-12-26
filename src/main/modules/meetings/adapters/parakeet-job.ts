import type { Span, Word } from '../domain/span';

export interface ParakeetJob {
  wavPath: string;
  window: Span;
  /** As falas do VAD dentro da janela: o corte dos pedaços cai entre elas. */
  speech: Span[];
  encoder: string;
  decoder: string;
  joiner: string;
  tokens: string;
  threads: number;
  /** Os termos que a busca prefere. Sem nenhum, a decodificação é a mais rápida, sem busca. */
  vocabulary: string[];
  /** Só a sessão da passada final pede reuso. Medições avulsas sempre decodificam. */
  previous?: string | null;
}

/** `decodeMs`: o tempo do modelo, sem a carga, para o benchmark. */
export type ParakeetResult = { words: Word[]; decodeMs: number; digest?: string } | { reused: true };
export type ParakeetMessage = { done: ParakeetResult } | { error: string };
