import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { gpuRun, type GpuState } from './gpu-run';

let state: GpuState;
beforeEach(() => {
  state = { enabled: () => true, broken: false, onBattery: () => false };
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

const attempt = (onGpu: () => Promise<string>, signal = new AbortController().signal, timeoutMs = 1_000) => {
  const release = vi.fn();
  const onCpu = vi.fn(async () => 'cpu');
  return { release, onCpu, result: gpuRun({ state, signal, timeoutMs, onGpu, release, onCpu }) };
};

it('fica com o resultado da placa quando ela responde', async () => {
  const { result, onCpu, release } = attempt(async () => 'placa');
  expect(await result).toBe('placa');
  expect(onCpu).not.toHaveBeenCalled();
  expect(release).not.toHaveBeenCalled();
});

it('faz na CPU quando a placa falha, e não volta a tentar a placa', async () => {
  const first = attempt(() => Promise.reject(new Error('sem memória')));
  expect(await first.result).toBe('cpu');
  expect(first.release).toHaveBeenCalledOnce();
  expect(state.broken).toBe(true);
  const onGpu = vi.fn(async () => 'placa');
  expect(await attempt(onGpu).result).toBe('cpu');
  expect(onGpu).not.toHaveBeenCalled();
});

it('não espera para sempre uma placa travada', async () => {
  const { result, release } = attempt(() => new Promise(() => {}), undefined, 20);
  expect(await result).toBe('cpu');
  expect(release).toHaveBeenCalledOnce();
});

it('um cancelamento não vira trabalho na CPU nem condena a placa', async () => {
  const controller = new AbortController();
  const { result, onCpu } = attempt(async () => {
    controller.abort(new Error('Cancelado.'));
    throw new Error('processo encerrado');
  }, controller.signal);
  await expect(result).rejects.toThrow('Cancelado.');
  expect(onCpu).not.toHaveBeenCalled();
  expect(state.broken).toBe(false);
});
