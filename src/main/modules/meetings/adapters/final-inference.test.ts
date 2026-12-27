import { describe, expect, it, vi } from 'vitest';
import { FINAL_MODEL } from '../domain/benchmark';
import { runFinalInference } from './final-inference';

function setup() {
  const controller = new AbortController();
  const output = { recognitionProvider: 'cuda', speakerProvider: 'cuda', result: 'gpu' };
  const run = vi.fn(async (_signal: AbortSignal) => output);
  const close = vi.fn(async () => {});
  const options = {
    signal: controller.signal,
    model: FINAL_MODEL,
    vocabulary: [],
    checkpoint: null,
    gpuEnabled: true,
    verifyPack: vi.fn(async (_signal: AbortSignal) => 'verified'),
    createGpuAttempt: vi.fn((_pack: string) => ({ run, close })),
    runCpu: vi.fn(async (_signal: AbortSignal) => 'cpu'),
    onFallback: vi.fn(),
  };
  return { controller, options, run, close, output };
}

describe('passada final com GPU opcional', () => {
  it.each([
    { gpuEnabled: false },
    { model: 'small' },
    { vocabulary: ['ERP'] },
    { vocabulary: [''] },
    { checkpoint: { stage: 'trechos' as const, words: [], windows: [] } },
  ])('seleciona CPU antes de abrir o pacote para %o', async (change) => {
    const { options } = setup();
    await expect(runFinalInference({ ...options, ...change })).resolves.toBe('cpu');
    expect(options.verifyPack).not.toHaveBeenCalled();
    expect(options.createGpuAttempt).not.toHaveBeenCalled();
    expect(options.runCpu).toHaveBeenCalledExactlyOnceWith(options.signal);
    expect(options.onFallback).not.toHaveBeenCalled();
  });

  it('verifica o pacote e encerra a tentativa antes de devolver o resultado', async () => {
    const { options, close, run } = setup();
    await expect(runFinalInference(options)).resolves.toBe('gpu');
    expect(options.verifyPack).toHaveBeenCalledExactlyOnceWith(options.signal);
    expect(options.createGpuAttempt).toHaveBeenCalledExactlyOnceWith('verified');
    expect(run).toHaveBeenCalledExactlyOnceWith(options.signal);
    expect(close).toHaveBeenCalledOnce();
    expect(options.runCpu).not.toHaveBeenCalled();
  });

  it('recusa pacote inválido sem carregar código nativo', async () => {
    const { options } = setup();
    options.verifyPack.mockRejectedValue(new Error('assinatura inválida'));
    await expect(runFinalInference(options)).resolves.toBe('cpu');
    expect(options.createGpuAttempt).not.toHaveBeenCalled();
    expect(options.onFallback).toHaveBeenCalledExactlyOnceWith('package');
  });

  it('tenta a CPU uma vez se não conseguiu criar a tentativa de GPU', async () => {
    const { options } = setup();
    options.createGpuAttempt.mockImplementation(() => {
      throw new Error('driver ausente');
    });
    await expect(runFinalInference(options)).resolves.toBe('cpu');
    expect(options.onFallback).toHaveBeenCalledExactlyOnceWith('worker');
    expect(options.runCpu).toHaveBeenCalledExactlyOnceWith(options.signal);
  });

  it.each(['recognitionProvider', 'speakerProvider'] as const)('descarta as duas etapas se %s não confirmou CUDA', async (field) => {
    const { options, output, close } = setup();
    output[field] = 'cpu';
    await expect(runFinalInference(options)).resolves.toBe('cpu');
    expect(close).toHaveBeenCalledBefore(options.runCpu);
    expect(options.onFallback).toHaveBeenCalledExactlyOnceWith('provider');
  });

  it('aguarda o encerramento antes da única tentativa de CPU e não propaga dados do erro nativo', async () => {
    const { options, run, close } = setup();
    run.mockRejectedValue(new Error('memória insuficiente em projeto privado'));
    const cpuError = new Error('falha da CPU');
    close.mockImplementation(async () => {
      await Promise.resolve();
      expect(options.runCpu).not.toHaveBeenCalled();
    });
    options.runCpu.mockRejectedValue(cpuError);
    await expect(runFinalInference(options)).rejects.toBe(cpuError);
    expect(options.onFallback).toHaveBeenCalledExactlyOnceWith('worker');
    expect(options.runCpu).toHaveBeenCalledExactlyOnceWith(options.signal);
    expect(close).toHaveBeenCalledOnce();
  });

  it('não inicia outra cadeia quando o encerramento não foi confirmado', async () => {
    const { options, run, close } = setup();
    run.mockRejectedValue(new Error('processo travou'));
    close.mockRejectedValue(new Error('processo ainda vivo'));
    await expect(runFinalInference(options)).rejects.toThrow('processo ainda vivo');
    expect(options.runCpu).not.toHaveBeenCalled();
  });

  it('respeita cancelamento antes de consultar o pacote', async () => {
    const { options, controller } = setup();
    controller.abort();
    await expect(runFinalInference(options)).rejects.toBe(controller.signal.reason);
    expect(options.verifyPack).not.toHaveBeenCalled();
    expect(options.runCpu).not.toHaveBeenCalled();
  });

  it('não lança processos se o cancelamento chegou durante a verificação', async () => {
    const { options, controller } = setup();
    options.verifyPack.mockImplementation(async () => {
      controller.abort();
      return 'verified';
    });
    await expect(runFinalInference(options)).rejects.toBe(controller.signal.reason);
    expect(options.createGpuAttempt).not.toHaveBeenCalled();
    expect(options.runCpu).not.toHaveBeenCalled();
  });

  it('encerra um worker bloqueado ao cancelar e não tenta a CPU', async () => {
    const { options, run, close, controller } = setup();
    const reason = new Error('cancelado');
    run.mockImplementation(() => {
      controller.abort(reason);
      return new Promise(() => {});
    });
    await expect(runFinalInference(options)).rejects.toBe(reason);
    expect(close).toHaveBeenCalledOnce();
    expect(options.onFallback).not.toHaveBeenCalled();
    expect(options.runCpu).not.toHaveBeenCalled();
  });

  it('descarta um resultado pronto se o cancelamento chegou durante o encerramento', async () => {
    const { options, controller, close } = setup();
    const reason = new Error('cancelado');
    close.mockImplementation(async () => controller.abort(reason));
    await expect(runFinalInference(options)).rejects.toBe(reason);
    expect(options.runCpu).not.toHaveBeenCalled();
  });
});
