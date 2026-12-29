import type { GraphicsCardStatus } from '../../../../shared/contracts';
import type { ModelDownload } from './voice-models';

/** Uma placa de vídeo que o Windows conhece. As virtuais, de acesso remoto, aparecem com zero de memória. */
export interface CardInfo {
  name: string;
  memoryGb: number;
}

/**
 * Os modelos ocupam perto de 4 GB, e o resto fica para a tela e os outros programas. É também o que
 * separa a placa dedicada da integrada, que divide a memória com o processador.
 */
const MIN_MEMORY_GB = 6;
/**
 * O lote de vozes do teste leva 46 ms numa RTX 3060 e 1.086 ms num Ryzen 5600G com 5 threads. Acima
 * deste limite o ganho não paga 1,26 GB de download. Só uma placa foi medida: é um ponto de partida.
 */
const MAX_TEST_MS = 200;

/** A maior placa que vale testar, ou null. */
export function candidateCard(cards: readonly CardInfo[]): CardInfo | null {
  const [largest] = cards.filter((card) => card.memoryGb >= MIN_MEMORY_GB).sort((a, b) => b.memoryGb - a.memoryGb);
  return largest ?? null;
}

export function fastEnough(testMs: number): boolean {
  return testMs <= MAX_TEST_MS;
}

/** Como está a placa depois que a pessoa ligou a opção. */
export function enabledCard(download: ModelDownload | null, failure: string | null): GraphicsCardStatus {
  const base = { name: null, downloadBytes: 0, progress: 0, error: null };
  if (download?.running) return { ...base, state: 'baixando', progress: download.progress };
  const error = failure ?? download?.error ?? null;
  return error ? { ...base, state: 'falhou', error } : { ...base, state: 'ligada' };
}

export const NO_OFFER: GraphicsCardStatus = { state: 'sem-oferta', name: null, downloadBytes: 0, progress: 0, error: null };
