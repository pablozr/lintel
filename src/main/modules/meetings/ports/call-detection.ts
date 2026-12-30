/** Quem usa o microfone, segundo o Windows (ADR-0045). */
export interface MicrophoneUsageReader {
  /** A saída de `reg query` da chave do microfone. Rejeita se a consulta falhar, demorar demais ou for abortada. */
  read(signal: AbortSignal): Promise<string>;
}

export interface CallWatcherDeps {
  microphone: MicrophoneUsageReader;
  notify(title: string, body: string): void;
  /** Se o Lintel está gravando: aí não há o que perguntar. */
  recording(): boolean;
  now(): number;
  intervalMs?: number;
}
