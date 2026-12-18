/** Um trecho de áudio, em milissegundos desde o início da trilha. */
export interface Span {
  startMs: number;
  endMs: number;
}

/** Uma palavra do Whisper, já na linha do tempo da trilha. */
export interface Word extends Span {
  text: string;
}
