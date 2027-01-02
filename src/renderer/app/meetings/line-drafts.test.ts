import { Injector, runInInjectionContext } from '@angular/core';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { LineDraft } from '../../../shared/contracts';
import { LINTEL_API } from '../core/api';
import { LineDrafts } from './line-drafts';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

const draft = (text: string, id = 'a'): LineDraft => ({ id, projectId: 'p', meetingId: 'm', from: { start: 0, end: 5, text: 'velha', speaker: 'me' }, text, speaker: 'me' });

function setup() {
  const disk = new Map<string, LineDraft>();
  const api = {
    list: vi.fn(async () => [...disk.values()]),
    keep: vi.fn(async (d: LineDraft) => void disk.set(d.id, d)),
    drop: vi.fn(async (id: string) => void disk.delete(id)),
  };
  const drafts = runInInjectionContext(Injector.create({ providers: [{ provide: LINTEL_API, useValue: { drafts: api } }] }), () => new LineDrafts());
  return { disk, api, drafts };
}

it('digitando sem parar, o disco nunca fica mais de 1 s atrás, e não recebe uma escrita por tecla', async () => {
  const { disk, api, drafts } = setup();
  for (let tenth = 0; tenth <= 50; tenth++) {
    drafts.keep(draft(String(tenth)));
    await vi.advanceTimersByTimeAsync(100);
    expect(tenth - Number(disk.get('a')?.text)).toBeLessThanOrEqual(10);
  }
  expect(api.keep.mock.calls.length).toBeLessThanOrEqual(7);
});

it('a falha ao gravar tenta de novo sozinha, sem erro solto', async () => {
  const { disk, api, drafts } = setup();
  api.keep.mockRejectedValueOnce(new Error('disco cheio'));
  drafts.keep(draft('nova'));
  await vi.advanceTimersByTimeAsync(1000);
  expect(disk.get('a')?.text).toBe('nova');
});

it('a gravação que falha depois de apagado não o traz de volta', async () => {
  const { disk, api, drafts } = setup();
  let fail = (): void => undefined;
  api.keep.mockImplementationOnce(() => new Promise((_, reject) => (fail = () => reject(new Error('EBUSY')))));
  drafts.keep(draft('nova'));
  drafts.keep(draft('mais nova'));
  void drafts.drop('a');
  fail();
  await vi.advanceTimersByTimeAsync(5000);
  expect([disk.size, api.keep.mock.calls.length]).toEqual([0, 1]);
});

it('o arquivo preso ao apagar é tentado de novo', async () => {
  const { disk, api, drafts } = setup();
  drafts.keep(draft('nova'));
  await vi.advanceTimersByTimeAsync(0);
  for (let i = 0; i < 20; i++) api.drop.mockRejectedValueOnce(new Error('EBUSY'));
  void drafts.drop('a');
  await vi.advanceTimersByTimeAsync(20_000);
  expect(disk.size).toBe(0);
});

it('a lista pedida antes de apagar não mostra o apagado, e falhar ao listar não derruba nada', async () => {
  const { disk, api, drafts } = setup();
  disk.set('a', draft('nova')).set('b', draft('outra', 'b'));
  const loading = drafts.load();
  void drafts.drop('a');
  await loading;
  expect(drafts.recovered().map((d) => d.id)).toEqual(['b']);
  api.list.mockRejectedValueOnce(new Error('EIO'));
  await drafts.load();
  expect(drafts.recovered().map((d) => d.id)).toEqual(['b']);
});
