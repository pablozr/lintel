import type { VoiceModels } from '../../../../shared/contracts';

/** O download dos modelos nesta abertura do app. Só na memória: o arquivo pela metade é que permite retomar. */
export interface ModelDownload {
  running: boolean;
  /** De 0 a 1, sobre o que faltava quando ele começou. */
  progress: number;
  error: string | null;
}

export function voiceModels(missingBytes: number, download: ModelDownload | null): VoiceModels {
  if (download?.running) return { state: 'baixando', missingBytes, progress: download.progress, error: null };
  if (missingBytes === 0) return { state: 'prontos', missingBytes: 0, progress: 1, error: null };
  if (download?.error) return { state: 'falhou', missingBytes, progress: 0, error: download.error };
  return { state: 'faltam', missingBytes, progress: 0, error: null };
}
