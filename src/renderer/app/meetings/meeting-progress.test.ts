/// <reference lib="dom" />
import '@angular/compiler';
import { signal } from '@angular/core';
import { afterEach, expect, it, vi } from 'vitest';
import type { AudioRetention, MeetingSummary, TranscriptState } from '../../../shared/contracts';
import { MeetingNav } from './meeting-nav';
import { MeetingsPanel } from './meetings-panel';

function meeting(id: string, state: TranscriptState = 'transcrevendo', progress = 0): MeetingSummary {
  return {
    id, mode: 'online', headphones: true, startedAt: '2026-12-17T14:30:00Z',
    endedAt: '2026-12-17T15:00:00Z', durationSec: 1800, interrupted: false, audio: ['mic'],
    transcript: { state, progress, error: null },
  };
}

async function panel(rows = [meeting('a')]) {
  vi.useFakeTimers();
  const api = {
    list: vi.fn(async () => rows),
    expiredAudio: vi.fn(async (): Promise<AudioRetention> => ({ days: 30, expired: [] })),
    summary: vi.fn(async (_project: string, id: string) => meeting(id, 'transcrevendo', 0.7)),
    transcribe: vi.fn(async () => [...rows, meeting('b', 'na-fila')]),
  };
  // Usa o temporizador e os métodos reais do painel sem montar o DOM.
  const p = Object.assign(Object.create(MeetingsPanel.prototype) as object, {
    api: { meetings: api }, meetings: signal<MeetingSummary[]>([]), projectId: signal('p'),
    visit: { pending: Promise.resolve(), nextFull: 0 },
    retention: signal<AudioRetention>({ days: null, expired: [] }),
    error: signal<string | null>(null), stopped: { emit: vi.fn() }, nav: new MeetingNav(),
  });
  const refresh = () => MeetingsPanel.prototype['refresh'].call(p, p.projectId());
  await refresh();
  return { api, p, refresh };
}

afterEach(() => { vi.useRealTimers(); });

it('o timer só consulta as ativas e reconcilia a lista e os prazos em um minuto', async () => {
  const ready = meeting('antiga', 'pronta');
  const { api, p } = await panel([meeting('a'), ready, meeting('b', 'na-fila')]);
  await vi.advanceTimersByTimeAsync(2000);
  expect(api.summary.mock.calls).toEqual([['p', 'a'], ['p', 'b']]);
  expect(p.meetings()[1]).toBe(ready);
  expect(p.meetings().map(m => m.transcript?.progress)).toEqual([0.7, 0, 0.7]);
  expect(api.list).toHaveBeenCalledTimes(1);
  expect(api.expiredAudio).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(58000);
  expect(api.list).toHaveBeenCalledTimes(2);
  expect(api.expiredAudio).toHaveBeenCalledTimes(2);
});

it('preserva a transição para pronta, avisa uma vez e continua até a última falha', async () => {
  const { api, p } = await panel([meeting('a'), meeting('b')]);
  api.summary.mockResolvedValueOnce(meeting('a', 'pronta'));
  api.list.mockResolvedValueOnce([meeting('b'), meeting('a', 'pronta')]);
  api.expiredAudio.mockResolvedValueOnce({ days: 1, expired: [meeting('a', 'pronta')] });
  await vi.advanceTimersByTimeAsync(2000);
  expect(p.retention().expired).toHaveLength(1);
  api.summary.mockResolvedValueOnce(meeting('b', 'falhou'));
  api.list.mockResolvedValueOnce([meeting('a', 'pronta'), meeting('b', 'falhou')]);
  await vi.advanceTimersByTimeAsync(6000);
  expect(api.summary).toHaveBeenCalledTimes(2);
  expect(api.list).toHaveBeenCalledTimes(3);
  expect(p.stopped.emit).toHaveBeenCalledTimes(1);
});

it('tenta novamente após erro na lista e remove a reunião que sumiu', async () => {
  const { api, p } = await panel();
  api.summary.mockRejectedValue(new Error('ausente'));
  api.list.mockRejectedValueOnce(new Error('IPC')).mockResolvedValueOnce([]);
  await vi.advanceTimersByTimeAsync(2000);
  expect(p.error()).toBe('IPC');
  await vi.advanceTimersByTimeAsync(4000);
  expect(p.meetings()).toEqual([]);
  expect(api.list).toHaveBeenCalledTimes(3);
  expect(p.stopped.emit).not.toHaveBeenCalled();
});

it('descarta a resposta do projeto anterior sem disparar a carga completa', async () => {
  const { api, p } = await panel();
  let resolve!: (m: MeetingSummary) => void;
  api.summary.mockReturnValueOnce(new Promise(done => { resolve = done; }));
  await vi.advanceTimersByTimeAsync(2000);
  p.projectId.set('outro');
  resolve(meeting('a', 'pronta'));
  await vi.advanceTimersByTimeAsync(4000);
  expect(api.list).toHaveBeenCalledTimes(1);
  expect(p.stopped.emit).not.toHaveBeenCalled();
});

it('aguarda a retenção antes de transcrever manualmente e rearmar um único timer', async () => {
  const { api, p, refresh } = await panel();
  let resolve!: (r: AudioRetention) => void;
  api.expiredAudio.mockReturnValueOnce(new Promise(done => { resolve = done; }));
  const loading = refresh();
  await vi.advanceTimersByTimeAsync(4000);
  const manual = MeetingsPanel.prototype['transcribe'].call(p, meeting('b', 'falhou'));
  await vi.advanceTimersByTimeAsync(4000);
  expect(api.transcribe).not.toHaveBeenCalled();
  expect(api.summary).not.toHaveBeenCalled();
  resolve({ days: 1, expired: [] });
  await Promise.all([loading, manual]);
  await vi.advanceTimersByTimeAsync(2000);
  expect(api.summary.mock.calls).toEqual([['p', 'a'], ['p', 'b']]);
});
