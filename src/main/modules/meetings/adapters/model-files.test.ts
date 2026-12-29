import { createHash } from 'node:crypto';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ensureModels, missingBytes, type ModelFile } from './model-files';

const body = new TextEncoder().encode('modelo de mentira');
const MODEL: ModelFile = {
  file: 'modelo.bin',
  bytes: body.byteLength,
  sha256: createHash('sha256').update(body).digest('hex'),
  url: 'https://exemplo.invalid/modelo.bin',
};
const never = new AbortController().signal;
let dir: string;
beforeEach(() => (dir = mkdtempSync(join(tmpdir(), 'lintel-modelos-'))));
afterEach(() => {
  vi.unstubAllGlobals();
  rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
});

it('dois pedidos do mesmo modelo ao mesmo tempo baixam uma vez só', async () => {
  const fetched = vi.fn(async () => new Response(body));
  vi.stubGlobal('fetch', fetched);
  expect(await missingBytes(dir, [MODEL])).toBe(MODEL.bytes);
  await Promise.all([ensureModels(dir, [MODEL], () => undefined, never), ensureModels(dir, [MODEL], () => undefined, never)]);
  expect(fetched).toHaveBeenCalledTimes(1);
  expect(readdirSync(dir)).toEqual(['modelo.bin']);
  expect(await missingBytes(dir, [MODEL])).toBe(0);
});

it('retoma um .part completo sem pedir os bytes além do fim', async () => {
  const fetched = vi.fn();
  vi.stubGlobal('fetch', fetched);
  writeFileSync(join(dir, 'modelo.bin.part'), body);
  const progress: number[] = [];
  await ensureModels(dir, [MODEL], (n) => progress.push(n), never);
  expect(fetched).not.toHaveBeenCalled();
  expect(progress).toEqual([1]);
  expect(readdirSync(dir)).toEqual(['modelo.bin']);
  expect(readFileSync(join(dir, 'modelo.bin'))).toEqual(Buffer.from(body));
});

it('baixa desde o começo se um .part completo tiver hash errado', async () => {
  const fetched = vi.fn(async () => new Response(body));
  vi.stubGlobal('fetch', fetched);
  writeFileSync(join(dir, 'modelo.bin.part'), Buffer.alloc(MODEL.bytes));
  await ensureModels(dir, [MODEL], () => undefined, never);
  expect(fetched).toHaveBeenCalledWith(MODEL.url, { signal: never, headers: {} });
  expect(readFileSync(join(dir, 'modelo.bin'))).toEqual(Buffer.from(body));
});

it('sem internet, diz o que fazer em português e não trava o próximo pedido', async () => {
  vi.stubGlobal('fetch', vi.fn().mockRejectedValueOnce(new TypeError('fetch failed')).mockResolvedValue(new Response(body)));
  await expect(ensureModels(dir, [MODEL], () => undefined, never)).rejects.toThrow('Confira a internet');
  await ensureModels(dir, [MODEL], () => undefined, never);
  expect(await missingBytes(dir, [MODEL])).toBe(0);
});

it('quem está na fila e é cancelado não espera o download da frente', async () => {
  let finish = (_: Response): void => undefined;
  const fetched = vi.fn(() => new Promise<Response>((resolve) => (finish = resolve)));
  vi.stubGlobal('fetch', fetched);
  const first = ensureModels(dir, [MODEL], () => undefined, never);
  // Sem esperar, o segundo pode entrar na fila antes do primeiro.
  await vi.waitFor(() => expect(fetched).toHaveBeenCalled(), 15_000);
  const controller = new AbortController();
  const second = ensureModels(dir, [MODEL], () => undefined, controller.signal);
  setTimeout(() => controller.abort(), 20);
  await expect(second).rejects.toThrow();
  finish(new Response(body));
  await first;
});

it('todo modelo do Hugging Face fixa o commit: o arquivo do `main` pode mudar e deixar de bater com o hash', () => {
  const sources = readdirSync(__dirname).filter((name) => name.endsWith('.ts') && !name.endsWith('.test.ts'));
  const revisions = sources.flatMap((name) => [...readFileSync(join(__dirname, name), 'utf8').matchAll(/\/resolve\/([^/'`]+)/g)].map((m) => m[1]!));
  expect(revisions.length).toBeGreaterThan(0);
  expect(revisions.filter((r) => !/^[0-9a-f]{40}$/.test(r))).toEqual([]);
});
