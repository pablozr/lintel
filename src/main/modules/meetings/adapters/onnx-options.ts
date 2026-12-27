import type { InferenceSession } from 'onnxruntime-node';

export type SessionOptions = InferenceSession.SessionOptions;

/** Só erros: o ONNX Runtime avisa de cada nó que fica na CPU, e aqui isso é esperado. */
const ERRORS_ONLY = 3;

/**
 * A placa de vídeo pelo DirectML. Sem placa, `create` falha, e o adapter volta para a CPU. O DirectML
 * exige `enableMemPattern` desligado.
 */
export const onGpu: SessionOptions = { executionProviders: ['dml', 'cpu'], enableMemPattern: false, logSeverityLevel: ERRORS_ONLY };

/** Para o encoder do Parakeet: com a fusão de grafo do DirectML a saída dele sai errada (cosseno de 0,21 contra a CPU). */
export const onGpuWithoutFusion: SessionOptions = {
  ...onGpu,
  graphOptimizationLevel: 'basic',
  extra: { ep: { dml: { disable_graph_fusion: '1' } } },
};

export const onCpu = (threads: number): SessionOptions => ({
  executionProviders: ['cpu'],
  intraOpNumThreads: threads,
  interOpNumThreads: 1,
  logSeverityLevel: ERRORS_ONLY,
});
