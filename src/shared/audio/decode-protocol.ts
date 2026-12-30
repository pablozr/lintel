/** A conversa entre o main e a janela oculta que decodifica um arquivo (ADR-0046). */
export const decodeChannels = {
  job: 'decode:job',
  read: 'decode:read',
  pcm: 'decode:pcm',
  done: 'decode:done',
} as const;

export interface DecodeJob {
  /** O tamanho do arquivo em bytes. */
  size: number;
  /** `probe` só lê o cabeçalho; `decode` entrega o áudio. */
  mode: 'probe' | 'decode';
  outRate: number;
  maxSeconds: number;
}

/** `seconds` é a duração que o arquivo declara; `error` é um código de `domain/audio-import`. */
export type DecodeResult = { error: string } | { error: null; seconds: number | null };
