import type { WhisperBenchmark } from '../../../../shared/contracts';

/** O que se sabe da máquina antes de rodar a passada final (ADR-0027). */
export interface MachineInfo {
  /** Núcleos lógicos. */
  cpus: number;
  /** Núcleos físicos. Com SMT, dois lógicos dividem um físico e o segundo rende pouco no ONNX. */
  cores: number;
  memoryGb: number;
  onBattery: boolean;
  /** As placas de vídeo que o Electron vê. Só registradas por enquanto: tudo roda na CPU (ADR-0027). */
  gpus: string[];
}

/** Como a passada final divide a CPU. */
export interface WorkPlan {
  /** `fraco`: a diarização espera a transcrição terminar, para não disputar os poucos núcleos. */
  tier: 'fraco' | 'normal';
  transcribeThreads: number;
  diarizeThreads: number;
  /** A diarização corre ao lado da transcrição. */
  parallel: boolean;
}

/** Com até 4 núcleos lógicos ou menos de 8 GB, as duas etapas juntas sufocam a máquina. */
const WEAK_CPUS = 4;
const WEAK_MEMORY_GB = 8;
/**
 * O small acima deste fator no benchmark marca uma CPU lenta, mesmo com muitos núcleos: o dobro
 * do limite do ao vivo.
 */
const WEAK_SMALL_RTF = 0.3;
/** Passar disso quase não acelera o Parakeet nem o whisper.cpp. */
const MAX_TRANSCRIBE_THREADS = 8;
/** A diarização ganha pouco acima de 4 threads. */
const MAX_DIARIZE_THREADS = 4;

/**
 * O orçamento conta núcleos físicos: com uma thread por físico, o segundo lógico de cada um fica para
 * o que a pessoa está usando, e o PC não trava. Um físico fica sempre para o sistema e o Teams; na
 * bateria, só metade deles trabalha. Na máquina normal, a diarização leva um terço do orçamento e
 * corre ao lado; na fraca, cada etapa usa tudo, uma depois da outra.
 */
export function planWork(info: MachineInfo, benchmark: WhisperBenchmark | null): WorkPlan {
  const budget = Math.max(1, info.onBattery ? Math.floor(info.cores / 2) : info.cores - 1);
  const small = benchmark?.rtf['small'];
  const weak = info.cpus <= WEAK_CPUS || info.memoryGb < WEAK_MEMORY_GB || (small !== undefined && small > WEAK_SMALL_RTF);
  if (weak || budget < 3) {
    return {
      tier: weak ? 'fraco' : 'normal',
      transcribeThreads: Math.min(MAX_TRANSCRIBE_THREADS, budget),
      diarizeThreads: Math.min(MAX_DIARIZE_THREADS, budget),
      parallel: false,
    };
  }
  const diarizeThreads = Math.min(MAX_DIARIZE_THREADS, Math.max(1, Math.round(budget / 3)));
  return {
    tier: 'normal',
    transcribeThreads: Math.min(MAX_TRANSCRIBE_THREADS, budget - diarizeThreads),
    diarizeThreads,
    parallel: true,
  };
}
