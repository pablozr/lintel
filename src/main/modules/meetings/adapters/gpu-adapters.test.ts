import { EventEmitter } from 'node:events';
import { mkdtemp, readdir, rm, writeFile, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Transcriber } from '../ports';
import { GpuDiarizer } from './gpu-diarizer';
import type { GpuState } from './gpu-run';
import { GpuTranscriber } from './gpu-transcriber';
import type { SherpaDiarizer } from './sherpa-diarizer';

const fork = vi.hoisted(() => vi.fn());
vi.mock('electron', () => ({ utilityProcess: { fork } }));
// Os dois rodam no processo principal, que não pode carregar o ONNX Runtime: é nativo, e uma queda dele fecharia o app.
vi.mock('onnxruntime-node', () => {
  throw new Error('O processo principal carregou o onnxruntime-node.');
});
const models = vi.hoisted(() => ({ missingBytes: vi.fn(async () => 0), ensureModels: vi.fn(async () => {}) }));
vi.mock('./model-files', () => models);

type Reply = (job: { kind: string }) => { done: unknown } | { error: string } | 'cai' | 'trava';
let reply: Reply;
let children: Child[];
class Child extends EventEmitter {
  jobs: string[] = [];
  kill = vi.fn(() => this.emit('exit', 0));
  postMessage(job: { kind: string }) {
    this.jobs.push(job.kind);
    const answer = reply(job);
    if (answer === 'trava') return;
    queueMicrotask(() => (answer === 'cai' ? this.emit('exit', 1) : this.emit('message', answer)));
  }
}

const span = { startMs: 0, endMs: 1_000 };
const cpuWords = [{ ...span, text: ' cpu' }];
const gpuWords = [{ ...span, text: ' placa' }];
const cpuTurns = { turns: [{ ...span, speaker: 0 }], centroids: {} };
const gpuTurns = { turns: [{ ...span, speaker: 1 }], centroids: {} };

let dir: string;
let state: GpuState;
let enabled: boolean;
let battery: boolean;
let signal: AbortSignal;
let cpuSession: { transcribe: ReturnType<typeof vi.fn>; close: ReturnType<typeof vi.fn> };
let transcriber: GpuTranscriber;
let diarizer: GpuDiarizer;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'lintel-placa-'));
  await mkdir(join(dir, 'parakeet-ptbr-gpu'));
  for (const half of [1, 2]) await writeFile(join(dir, 'parakeet-ptbr-gpu', `encoder-4x1030-${half}.onnx`), 'derivado');
  enabled = true;
  battery = false;
  state = { enabled: () => enabled, broken: false, onBattery: () => battery };
  signal = new AbortController().signal;
  children = [];
  reply = (job) => ({ done: job.kind === 'transcrever' ? { words: gpuWords } : job.kind === 'separar' ? gpuTurns : {} });
  fork.mockReset().mockImplementation(() => {
    const child = new Child();
    children.push(child);
    queueMicrotask(() => child.emit('spawn'));
    return child;
  });
  models.missingBytes.mockReset().mockResolvedValue(0);
  models.ensureModels.mockReset().mockResolvedValue(undefined);
  cpuSession = { transcribe: vi.fn(async () => cpuWords), close: vi.fn(async () => {}) };
  const cpu = { missing: async () => 0, prepare: vi.fn(async () => {}), openSession: () => cpuSession } as unknown as Transcriber;
  transcriber = new GpuTranscriber(cpu, 'worker', dir, state);
  const cpuDiarizer = { model: 'titanet', prepare: async () => {}, diarize: vi.fn(async () => cpuTurns) } as unknown as SherpaDiarizer;
  diarizer = new GpuDiarizer(cpuDiarizer, 'worker', dir, state);
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(async () => {
  vi.restoreAllMocks();
  await rm(dir, { recursive: true, force: true });
});

const open = (vocabulary: string[] = []) => transcriber.openSession({ model: 'parakeet', vocabulary }, signal)!;
const speech = { speech: [span], denoise: false, threads: 1 };

it('escreve em algarismos os números que o modelo da placa dita por extenso', async () => {
  const spoken = ['trinta', 'e', 'cinco', 'pessoas'].map((text, i) => ({ text, startMs: i * 100, endMs: i * 100 + 90 }));
  reply = (job) => ({ done: job.kind === 'transcrever' ? { words: spoken } : {} });
  expect(await open().transcribe('mic', span, [span], 2)).toMatchObject([{ text: '35', startMs: 0, endMs: 290 }, { text: 'pessoas' }]);
});

it('abre o modelo antes da primeira janela e o reaproveita nas seguintes', async () => {
  const session = open();
  await vi.waitFor(() => expect(children[0]?.jobs).toEqual(['abrir']));
  expect(await session.transcribe('mic', span, [span], 2)).toEqual(gpuWords);
  expect(await session.transcribe('sistema', span, [span], 2)).toEqual(gpuWords);
  expect(children.map((child) => child.jobs)).toEqual([['abrir', 'transcrever', 'transcrever']]);
  await session.close();
  expect(children[0]!.kill).toHaveBeenCalledOnce();
  expect(cpuSession.close).toHaveBeenCalledOnce();
});

it.each([
  ['desligada', () => (enabled = false), []],
  ['com vocabulário no projeto', () => {}, ['Lintel']],
  ['na bateria', () => (battery = true), []],
  ['depois de uma falha', () => (state.broken = true), []],
])('não abre a placa %s', (_, arrange, vocabulary) => {
  arrange();
  expect(open(vocabulary)).toBe(cpuSession);
  expect(fork).not.toHaveBeenCalled();
});

it.each<[string, Reply]>([
  ['não abre o modelo', () => ({ error: 'sem memória na placa' })],
  ['cai no meio de uma janela', (job) => (job.kind === 'abrir' ? { done: {} } : 'cai')],
])('devolve a janela para a CPU, com as threads do plano, quando a placa %s', async (_, failure) => {
  reply = failure;
  const session = open();
  expect(await session.transcribe('mic', span, [span], 3)).toEqual(cpuWords);
  expect(cpuSession.transcribe).toHaveBeenCalledExactlyOnceWith('mic', span, [span], 3);
  expect(await session.transcribe('sistema', span, [span], 3)).toEqual(cpuWords);
  // Uma tentativa só, e o arquivo feito nesta máquina sai: pode ser ele o corrompido.
  expect(children).toHaveLength(1);
  await vi.waitFor(async () => expect(await readdir(join(dir, 'parakeet-ptbr-gpu'))).toEqual([]));
  await session.close();
});

it('um cancelamento encerra o processo sem passar para a CPU', async () => {
  const controller = new AbortController();
  signal = controller.signal;
  reply = (job) => (job.kind === 'abrir' ? { done: {} } : 'trava');
  const pending = open().transcribe('mic', span, [span], 2);
  const failed = expect(pending).rejects.toThrow('Cancelado pela pessoa.');
  await vi.waitFor(() => expect(children[0]?.jobs).toContain('transcrever'));
  controller.abort(new Error('Cancelado pela pessoa.'));
  await failed;
  expect(children[0]!.kill).toHaveBeenCalledOnce();
  expect(cpuSession.transcribe).not.toHaveBeenCalled();
  expect(state.broken).toBe(false);
});

it('sem rede para baixar os modelos da placa, a reunião segue na CPU', async () => {
  models.ensureModels.mockRejectedValue(new Error('conexão caiu'));
  await transcriber.prepare('parakeet', () => {}, signal);
  expect(state.broken).toBe(true);
  expect(open()).toBe(cpuSession);
});

it('cancelar o download dos modelos da placa cancela a preparação', async () => {
  signal = AbortSignal.abort(new Error('Cancelado pela pessoa.'));
  models.ensureModels.mockRejectedValue(new Error('conexão fechada'));
  await expect(transcriber.prepare('parakeet', () => {}, signal)).rejects.toThrow('Cancelado pela pessoa.');
  expect(state.broken).toBe(false);
});

it('separa os falantes na placa, e na CPU se ela falhar ou se houver redução de ruído', async () => {
  const session = diarizer.openSession(signal)!;
  expect(await session.diarize('sistema', { ...speech, denoise: true })).toEqual(cpuTurns);
  expect(await session.diarize('sistema', speech)).toEqual(gpuTurns);
  reply = () => 'cai';
  expect(await session.diarize('mic', speech)).toEqual(cpuTurns);
  expect(state.broken).toBe(true);
  expect(diarizer.openSession(signal)).toBeUndefined();
  await session.close();
});

it('sem conseguir preparar os modelos de voz da placa, os falantes seguem na CPU', async () => {
  await diarizer.prepare({ denoise: false }, () => {}, signal);
  expect(state.broken).toBe(true);
  expect(await diarizer.diarize('sistema', speech, signal)).toEqual(cpuTurns);
});
