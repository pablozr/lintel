/** A placa de vídeo nesta execução do app, dividida entre a transcrição e a separação de falantes. */
export interface GpuState {
  /** A opção nas configurações. */
  enabled(): boolean;
  /**
   * A placa já falhou: até o app reabrir, tudo vai para a CPU. Tentar de novo em cada janela faria a
   * reunião esperar a mesma falha várias vezes.
   */
  broken: boolean;
  /** Por que falhou, para as configurações mostrarem. */
  failure?: string;
  /** Na bateria a placa descansa: ela a esvazia depressa. Vale para as reuniões que começarem assim. */
  onBattery(): boolean;
}

export interface GpuRun<Result> {
  state: GpuState;
  signal: AbortSignal;
  timeoutMs: number;
  onGpu: () => Promise<Result>;
  /** Encerra o processo da placa e descarta o que ele deixou. */
  release: () => void;
  onCpu: () => Promise<Result>;
}

/** Desiste da placa até o app reabrir. Um cancelamento não é falha dela: ele segue adiante. */
export function giveUpOnGpu(state: GpuState, signal: AbortSignal, error: unknown): void {
  signal.throwIfAborted();
  state.broken = true;
  state.failure = error instanceof Error ? error.message : String(error);
  console.error(`Placa de vídeo indisponível, seguindo na CPU: ${state.failure}`);
}

/** Tenta na placa e, se ela falhar ou travar, faz na CPU. */
export async function gpuRun<Result>({ state, signal, timeoutMs, onGpu, release, onCpu }: GpuRun<Result>): Promise<Result> {
  if (state.broken) {
    release();
    return onCpu();
  }
  let timer: NodeJS.Timeout | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`a placa não respondeu em ${timeoutMs / 1000} s`)), timeoutMs);
  });
  try {
    return await Promise.race([onGpu(), late]);
  } catch (error) {
    giveUpOnGpu(state, signal, error);
    release();
    return onCpu();
  } finally {
    clearTimeout(timer);
  }
}
