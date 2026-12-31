import type { VoiceModels } from '../../../../shared/contracts';

/** O download dos modelos nesta abertura do app. Só na memória: o arquivo pela metade é que permite retomar. */
export interface ModelDownload {
  running: boolean;
  /** De 0 a 1, sobre o que faltava quando ele começou. */
  progress: number;
  error: string | null;
}

/** `optional` é o que falta do motor ao vivo: entra no tamanho do download, mas o app funciona sem ele. */
export function voiceModels(essential: number, optional: number, download: ModelDownload | null): VoiceModels {
  const missingBytes = essential + optional;
  if (essential === 0) return { state: 'prontos', missingBytes: 0, progress: 1, error: null };
  if (download?.running) return { state: 'baixando', missingBytes, progress: download.progress, error: null };
  if (download?.error) return { state: 'falhou', missingBytes, progress: 0, error: download.error };
  return { state: 'faltam', missingBytes, progress: 0, error: null };
}
