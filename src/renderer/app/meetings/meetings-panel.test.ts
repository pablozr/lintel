/// <reference lib="dom" />
import { execFileSync } from 'node:child_process';
import { signal } from '@angular/core';
import { expect, it, vi } from 'vitest';
import type { AudioRetention, MeetingSummary, TranscriptState } from '../../../shared/contracts';
import { Confirm } from '../core/confirm';
import { MeetingsPanel } from './meetings-panel';

function meeting(id: string, state: TranscriptState | null = 'pronta'): MeetingSummary {
  return {
    id, mode: 'online', headphones: true, startedAt: '2026-12-17T14:30:00Z',
    endedAt: '2026-12-17T15:00:00Z', durationSec: 1800, interrupted: false, audio: ['mic', 'sistema'],
    transcript: state && { state, progress: state === 'pronta' ? 1 : 0.5, error: null },
  };
}

// Exercita o load real com sinais do Angular, sem montar o DOM nem iniciar o temporizador.
function panel(before: MeetingSummary[], next: MeetingSummary[]) {
  const api = {
    list: vi.fn(async () => structuredClone(next)),
    expiredAudio: vi.fn(async (): Promise<AudioRetention> => ({ days: 30, expired: [] })),
  };
  const state = {
    api: { meetings: api },
    meetings: signal(before),
    retention: signal<AudioRetention>({ days: null, expired: [] }),
    error: signal<string | null>(null),
    stopped: { emit: vi.fn() },
  };
  return { ...state, load: () => MeetingsPanel.prototype['load'].call(state, 'projeto') };
}

it('avisa uma vez quando duas transcrições terminam, mesmo se a lista mudar de ordem', async () => {
  const p = panel([meeting('a', 'na-fila'), meeting('b', 'separando-falantes')], [meeting('b'), meeting('a')]);
  await p.load();
  expect(p.stopped.emit).toHaveBeenCalledTimes(1);
  await p.load();
  expect(p.stopped.emit).toHaveBeenCalledTimes(1);
  expect(p.retention().days).toBe(30);
});

it('mantém o aviso de não importar de novo quando a lista falha outra vez', async () => {
  const p = panel([meeting('a')], []);
  const state = {
    ...p,
    importing: signal(null),
    visit: { pending: Promise.resolve(), nextFull: 0 },
    projectId: () => 'projeto',
    refresh: p.load,
  };
  p.api.meetings.list.mockRejectedValueOnce(new Error('EPERM: pasta presa'));
  await MeetingsPanel.prototype['imported'].call(state, { meetings: [], warning: 'Não importe de novo.' });
  expect(p.error()).toBe('Não importe de novo.');
  expect(p.meetings()).toHaveLength(1);
});

it('ignora reuniões novas, removidas, sem transcrição e com falha', async () => {
  const p = panel(
    [meeting('a', 'baixando'), meeting('b', null), meeting('c', 'falhou'), meeting('d', 'medindo')],
    [meeting('nova'), meeting('b'), meeting('c'), meeting('d', 'falhou')],
  );
  await p.load();
  expect(p.error()).toBeNull();
  expect(p.stopped.emit).not.toHaveBeenCalled();
});

it('considera a primeira ocorrência se o histórico repetir um id', async () => {
  const p = panel([meeting('a'), meeting('a', 'transcrevendo')], [meeting('a')]);
  await p.load();
  expect(p.error()).toBeNull();
  expect(p.stopped.emit).not.toHaveBeenCalled();
});

it.each(['list', 'expiredAudio'] as const)('mostra a rejeição de %s sem emitir conclusão', async (method) => {
  const before = [meeting('a', 'transcrevendo')];
  const next = [meeting('a')];
  const p = panel(before, next);
  p.api.meetings[method].mockRejectedValueOnce(new Error('IPC interrompido'));
  await p.load();
  expect(p.error()).toBe('IPC interrompido');
  expect(p.meetings()).toEqual(method === 'list' ? before : next);
  expect(p.retention().days).toBeNull();
  expect(p.stopped.emit).not.toHaveBeenCalled();
});

it('uma consulta sem resposta não impede outra de detectar a conclusão', async () => {
  const p = panel([meeting('a', 'transcrevendo')], [meeting('a')]);
  p.api.meetings.list.mockReturnValueOnce(new Promise(() => {}));
  void p.load();
  expect(p.api.meetings.expiredAudio).not.toHaveBeenCalled();
  await p.load();
  expect(p.stopped.emit).toHaveBeenCalledTimes(1);
});

it('consulta os ids anteriores em tempo linear mesmo com um histórico de reuniões prontas', async () => {
  let reads = 0;
  const rows = Array.from({ length: 500 }, (_, i) => meeting(String(i), i ? 'pronta' : 'transcrevendo'));
  const before = rows.map((m) => ({
    ...m,
    get id() {
      reads++;
      return m.id;
    },
  }));
  const p = panel(before, rows);
  await p.load();
  expect(p.error()).toBeNull();
  expect(reads).toBeLessThanOrEqual(2 * rows.length);
});

// PowerShell: $env:LINTEL_BENCH_POLL='1'; npx vitest run meetings-panel.test --pool=forks --reporter=verbose --silent=false
// Para medir a versão anterior, leve só este teste à revisão base e acrescente -t mede.
// Use 'single' para limitar o processo do teste a um processador lógico no Windows.
const bench = process.env['LINTEL_BENCH_POLL'];
it.runIf(bench)('mede a mediana de load com cópia da lista, sem transporte IPC nem DOM', async () => {
  if (bench === 'single') {
    execFileSync('powershell.exe', ['-NoProfile', '-Command', `
      $p = Get-Process -Id ${process.pid}
      $mask = if ($p.ProcessorAffinity.ToInt64() -band 128) { 128 } else { 1 }
      $p.ProcessorAffinity = $mask
      $p.Refresh()
      if ($p.ProcessorAffinity -ne $mask) { exit 1 }
    `]);
  }
  for (const n of [100, 1000, 5000, 20000]) {
    const rows = Array.from({ length: n }, (_, i) => meeting('2026-12-17-' + i, i ? 'pronta' : 'transcrevendo'));
    const p = panel(structuredClone(rows), rows);
    await p.load();
    const times = [];
    for (let i = 0; i < 7; i++) {
      const start = performance.now();
      await p.load();
      times.push(performance.now() - start);
    }
    expect(p.error()).toBeNull();
    expect(p.stopped.emit).not.toHaveBeenCalled();
    console.log(bench, n, times.sort((a, b) => a - b)[3]?.toFixed(2), 'ms');
  }
}, 180_000);

it.each([null, new Error('pasta presa')])('apaga o áudio do projeto da pergunta e não mexe na tela do outro que abriu (%s)', async (failure) => {
  const confirm = new Confirm();
  const deleteAudio = vi.fn(async () => {
    if (failure) throw failure;
  });
  const state = {
    confirm,
    api: { meetings: { deleteAudio } },
    visit: {},
    projectId: signal('A'),
    error: signal<string | null>(null),
    refresh: vi.fn(),
  };
  const done = MeetingsPanel.prototype['deleteAudio'].call(state, meeting('2026-12-17-1430'));
  state.projectId.set('B');
  state.visit = {};
  expect(deleteAudio).not.toHaveBeenCalled();
  confirm.answer(true);
  await done;
  expect(deleteAudio).toHaveBeenCalledExactlyOnceWith('A', '2026-12-17-1430');
  expect(state.refresh).not.toHaveBeenCalled();
  expect(state.error()).toBeNull();
});
