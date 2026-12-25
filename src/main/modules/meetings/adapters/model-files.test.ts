import { createHash } from 'node:crypto';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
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
  rmSync(dir, { recursive: true, force: true });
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

it('sem internet, diz o que fazer em português e não trava o próximo pedido', async () => {
  vi.stubGlobal('fetch', vi.fn().mockRejectedValueOnce(new TypeError('fetch failed')).mockResolvedValue(new Response(body)));
  await expect(ensureModels(dir, [MODEL], () => undefined, never)).rejects.toThrow('Confira a internet');
  await ensureModels(dir, [MODEL], () => undefined, never);
  expect(await missingBytes(dir, [MODEL])).toBe(0);
});

it('quem está na fila e é cancelado não espera o download da frente', async () => {
  let finish = (_: Response): void => undefined;
  vi.stubGlobal('fetch', () => new Promise<Response>((resolve) => (finish = resolve)));
  const first = ensureModels(dir, [MODEL], () => undefined, never);
  const controller = new AbortController();
  const second = ensureModels(dir, [MODEL], () => undefined, controller.signal);
  setTimeout(() => controller.abort(), 20);
  await expect(second).rejects.toThrow();
  finish(new Response(body));
  await first;
});
