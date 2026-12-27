import { FINAL_MODEL } from '../domain/benchmark';
import type { TranscribeContext, TranscriptionSessionOptions } from '../ports';

type FallbackReason = 'package' | 'worker' | 'provider';

interface GpuAttempt<Result> {
  /** Os provedores vêm da execução observada, nunca da configuração solicitada. */
  run(signal: AbortSignal): Promise<{
    recognitionProvider: string;
    speakerProvider: string;
    result: Result;
  }>;
  /** Interrompe as duas etapas e aguarda a saída dos processos, inclusive se run ainda não respondeu. */
  close(): Promise<void>;
}

interface InferenceOptions<Pack, Result>
  extends Pick<TranscribeContext, 'signal' | 'checkpoint'>,
    Pick<TranscriptionSessionOptions, 'model' | 'vocabulary'> {
  gpuEnabled: boolean;
  verifyPack(signal: AbortSignal): Promise<Pack>;
  /** Só cria o dono dos recursos. O carregamento nativo começa em run, já protegido por close. */
  createGpuAttempt(pack: Pack): GpuAttempt<Result>;
  /** Inicia a cadeia original, sem cache, workers ou resultados da tentativa CUDA. */
  runCpu(signal: AbortSignal): Promise<Result>;
  onFallback(reason: FallbackReason): void;
}

/**
 * Política da proposta 0039. Vale para a inferência completa, antes de publicar palavras,
 * turnos ou centroides. Não repetir transcribeMeeting aqui: ele já grava efeitos duráveis.
 * Cada tentativa GPU mantém os resultados privados até ambas as etapas terminarem.
 */
export async function runFinalInference<Pack, Result>(options: InferenceOptions<Pack, Result>): Promise<Result> {
  const { signal, model, vocabulary, checkpoint } = options;
  signal.throwIfAborted();
  // Checkpoints antigos não registram o backend. Só a CPU pode retomá-los.
  if (options.gpuEnabled !== true || model !== FINAL_MODEL || vocabulary.length || checkpoint !== null) {
    return options.runCpu(signal);
  }

  let reason: FallbackReason = 'package';
  let attempt: GpuAttempt<Result> | undefined;
  try {
    const pack = await options.verifyPack(signal);
    signal.throwIfAborted();
    reason = 'worker';
    attempt = options.createGpuAttempt(pack);
    signal.throwIfAborted();
    const output = await runUntilCancelled(attempt, signal);
    if (output.recognitionProvider === 'cuda' && output.speakerProvider === 'cuda') return output.result;
    reason = 'provider';
  } catch {
    // A mensagem nativa pode conter caminhos ou trechos do áudio. Só repassamos a categoria.
    signal.throwIfAborted();
  } finally {
    // Falha no encerramento é fatal. Nunca abrir a CPU com um processo anterior ainda vivo.
    await attempt?.close();
    signal.throwIfAborted();
  }

  options.onFallback(reason);
  signal.throwIfAborted();
  return options.runCpu(signal);
}

async function runUntilCancelled<Result>(attempt: GpuAttempt<Result>, signal: AbortSignal) {
  // Um processo bloqueado em código nativo pode nunca responder ao cancelamento.
  let abort!: () => void;
  const cancelled = new Promise<never>((_, reject) => {
    abort = () => reject(signal.reason);
    signal.addEventListener('abort', abort, { once: true });
  });
  try {
    return await Promise.race([attempt.run(signal), cancelled]);
  } finally {
    signal.removeEventListener('abort', abort);
  }
}
