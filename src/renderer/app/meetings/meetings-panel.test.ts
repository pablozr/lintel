/// <reference lib="dom" />
import '@angular/compiler';
import { execFileSync } from 'node:child_process';
import { signal } from '@angular/core';
import { describe, expect, it, vi } from 'vitest';
import type { AudioRetention, MeetingSummary, TranscriptState } from '../../../shared/contracts';
import { Confirm } from '../core/confirm';
import { ImportTranscriptDialog } from './import-transcript-dialog';
import { MeetingNav } from './meeting-nav';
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
    nav: new MeetingNav(),
    tellReader: MeetingsPanel.prototype['tellReader'],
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
    nav: new MeetingNav(),
    refresh: p.load,
    refreshKeeping: MeetingsPanel.prototype['refreshKeeping'],
  };
  p.api.meetings.list.mockRejectedValueOnce(new Error('EPERM: pasta presa'));
  await MeetingsPanel.prototype['imported'].call(state, { meetings: [], warning: 'Não importe de novo.' });
  expect(p.error()).toBe('Não importe de novo.');
  expect(p.meetings()).toHaveLength(1);
});

// Troca de projeto (ou de etapa) com a lista ainda sendo relida depois de importar.
function importing() {
  const p = panel([meeting('a')], []);
  let project = 'projeto';
  const waiting: ((failure?: string) => void)[] = [];
  const state = {
    ...p,
    nav: new MeetingNav(),
    importing: signal(null),
    visit: { pending: Promise.resolve(), nextFull: 0 },
    projectId: () => project,
    destroyed: false,
    retentionOpen: signal(false),
    refreshKeeping: MeetingsPanel.prototype['refreshKeeping'],
    refresh: () =>
      new Promise<void>((resolve) =>
        waiting.push((failure) => {
          if (failure) p.error.set(failure);
          resolve();
        }),
      ),
  };
  return {
    ...state,
    imported: () => MeetingsPanel.prototype['imported'].call(state, { meetings: [], warning: 'Não importe de novo.' }),
    /** O que o efeito do `projectId` faz numa visita nova. */
    go(to: string) {
      project = to;
      state.visit = { pending: Promise.resolve(), nextFull: 0 };
      return MeetingsPanel.prototype['openProject'].call(state, to);
    },
    leaveScreen: () => {
      state.destroyed = true;
      state.visit = { pending: Promise.resolve(), nextFull: 0 };
    },
    /** A lista chega, ou falha, para todas as releituras em espera. */
    release: (failure?: string) => waiting.splice(0).forEach((done) => done(failure)),
  };
}

it('o aviso não aparece no outro projeto e volta quando a pessoa volta ao dele', async () => {
  const p = importing();
  const done = p.imported();
  void p.go('outro');
  p.release();
  await done;
  expect(p.error()).toBeNull();
  const back = p.go('projeto');
  expect(p.error()).toBe('Não importe de novo.');
  p.release();
  await back;
  void p.go('projeto');
  expect(p.error()).toBeNull();
});

it('o aviso guardado continua na tela se a lista falha na volta ao projeto', async () => {
  const p = importing();
  const done = p.imported();
  void p.go('outro');
  p.release();
  await done;
  const back = p.go('projeto');
  p.release('EPERM: pasta presa');
  await back;
  expect(p.error()).toBe('Não importe de novo.');
});

it('sair do projeto antes de a lista chegar guarda o aviso outra vez', async () => {
  const p = importing();
  const done = p.imported();
  void p.go('outro');
  p.release();
  await done;
  const back = p.go('projeto');
  void p.go('outro');
  p.release();
  await back;
  expect(p.error()).toBeNull();
  expect(p.nav.importWarning('projeto')).toBe('Não importe de novo.');
});

it('ir a outro projeto e voltar antes de a lista chegar não perde o aviso', async () => {
  const p = importing();
  const done = p.imported();
  void p.go('outro');
  void p.go('projeto');
  p.release();
  await done;
  expect(p.error()).toBe('Não importe de novo.');
});

// Com o `refresh` e o `load` de verdade: a lista de cada visita é solta à mão, na ordem em que foi pedida.
function realPanel() {
  const lists: { ok: () => void; fail: () => void }[] = [];
  const tick = () => new Promise((resolve) => setTimeout(resolve, 5));
  let project = 'projeto';
  const error = signal<string | null>(null);
  const state = Object.assign(Object.create(MeetingsPanel.prototype), {
    api: {
      meetings: {
        list: () => new Promise<MeetingSummary[]>((ok, no) => lists.push({ ok: () => ok([]), fail: () => no(new Error('EPERM: pasta presa')) })),
        expiredAudio: async (): Promise<AudioRetention> => ({ days: null, expired: [] }),
      },
    },
    nav: new MeetingNav(),
    error,
    visit: { pending: Promise.resolve(), nextFull: 0 },
    destroyed: false,
    keeping: null,
    projectId: () => project,
    meetings: signal<MeetingSummary[]>([]),
    retention: signal<AudioRetention>({ days: null, expired: [] }),
    retentionOpen: signal(false),
    importing: signal(null),
    stopped: { emit: vi.fn() },
  });
  return {
    error,
    imported: async (warning: string | null) => {
      void state.imported({ meetings: [], warning });
      await tick();
    },
    go: async (to: string) => {
      state.visit = { pending: Promise.resolve(), nextFull: 0 };
      project = to;
      void state.openProject(to);
      await tick();
    },
    /** Solta a lista de número `n`, contando desde a primeira pedida. */
    answer: async (n: number, how: 'ok' | 'fail' = 'ok') => {
      lists[n]![how]();
      await tick();
    },
  };
}

it('ir e voltar antes de a lista chegar não perde o aviso se a lista da volta falha', async () => {
  const p = realPanel();
  await p.imported('Não importe de novo.');
  await p.go('outro');
  await p.go('projeto');
  await p.answer(0);
  await p.answer(2, 'fail');
  expect(p.error()).toBe('Não importe de novo.');
});

it('a lista de uma visita antiga não dá por visto o aviso da visita atual', async () => {
  const p = realPanel();
  await p.imported('A');
  await p.go('outro');
  await p.go('projeto');
  await p.answer(0);
  await p.go('outro');
  await p.go('projeto');
  expect(p.error()).toBe('A');
});

it.each([
  ['com outro aviso', 'B', 'B'],
  ['com o mesmo aviso', 'A', 'A'],
  ['sem aviso', null, 'A'],
])('duas importações seguidas, a segunda %s: a lista da primeira não apaga o que está guardado', async (_, second, shown) => {
  const p = realPanel();
  await p.imported('A');
  await p.imported(second);
  await p.answer(0);
  expect(p.error()).toBe(shown);
  await p.go('outro');
  await p.go('projeto');
  expect(p.error()).toBe(shown);
});

it('o aviso de duas importações seguidas deixa de estar guardado quando a última lista termina', async () => {
  const p = realPanel();
  await p.imported('A');
  await p.imported('B');
  await p.answer(0);
  await p.answer(1, 'fail');
  expect(p.error()).toBe('B');
  await p.go('outro');
  await p.go('projeto');
  expect(p.error()).toBeNull();
});

it('sair da tela durante a releitura guarda o aviso para a próxima visita', async () => {
  const p = importing();
  const done = p.imported();
  p.leaveScreen();
  p.release();
  await done;
  expect(p.nav.importWarning('projeto')).toBe('Não importe de novo.');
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

describe('importar gravação', () => {
  function chooser() {
    const api = {
      chooseTranscript: vi.fn(async () => null),
      chooseRecording: vi.fn(async () => ({ fileName: 'a.m4a', modifiedAt: '2026-12-20T10:00:00Z' })),
    };
    const state = {
      api: { meetings: api },
      visit: {},
      projectId: () => 'projeto',
      importing: signal<unknown>(null),
      error: signal<string | null>(null),
    };
    return { ...state, choose: (kind: 'vtt' | 'audio') => MeetingsPanel.prototype['choose'].call(state, kind) };
  }

  it('cada item do menu usa o seu seletor e guarda o tipo', async () => {
    const p = chooser();
    await p.choose('audio');
    expect(p.api.meetings.chooseTranscript).not.toHaveBeenCalled();
    expect(p.importing()).toMatchObject({ kind: 'audio', chosen: { fileName: 'a.m4a' } });
    await p.choose('vtt');
    expect(p.importing()).toBeNull();
  });

  it('mostra por que o arquivo foi recusado', async () => {
    const p = chooser();
    p.api.meetings.chooseRecording.mockRejectedValueOnce(new Error('Este arquivo não tem trilha de áudio.'));
    await p.choose('audio');
    expect(p.error()).toContain('não tem trilha de áudio');
  });

  function dialog(kind: 'vtt' | 'audio', result: unknown = null) {
    const api = {
      importTranscript: vi.fn(async () => result),
      importRecording: vi.fn(async () => result),
      cancelImport: vi.fn(async () => undefined),
      onImportProgress: vi.fn(() => stop),
    };
    const stop = vi.fn();
    const state = {
      api: { meetings: api },
      kind: () => kind,
      projectId: () => 'projeto',
      when: () => '2026-12-20T10:00',
      busy: signal(false),
      canceling: signal(false),
      percent: signal(0),
      error: signal<string | null>(null),
      destroyed: false,
      imported: { emit: vi.fn() },
      closed: { emit: vi.fn() },
    };
    const proto = ImportTranscriptDialog.prototype;
    return { ...state, stop, close: () => proto['close'].call(state), confirm: () => proto['confirm'].call(state) };
  }

  it('cancelar no meio da gravação pede o cancelamento; na transcrição, não há o que cancelar', () => {
    const audio = dialog('audio');
    audio.busy.set(true);
    audio.close();
    expect(audio.api.meetings.cancelImport).toHaveBeenCalledTimes(1);
    expect(audio.closed.emit).not.toHaveBeenCalled();
    const vtt = dialog('vtt');
    vtt.busy.set(true);
    vtt.close();
    expect(vtt.api.meetings.cancelImport).not.toHaveBeenCalled();
    expect(vtt.closed.emit).not.toHaveBeenCalled();
  });

  it('cancelada, fecha sem avisar de importação; concluída, entrega o resultado', async () => {
    const canceled = dialog('audio', null);
    await canceled.confirm();
    expect(canceled.closed.emit).toHaveBeenCalled();
    expect(canceled.imported.emit).not.toHaveBeenCalled();
    expect(canceled.stop).toHaveBeenCalled();
    const done = dialog('audio', { meetings: [], warning: null });
    await done.confirm();
    expect(done.imported.emit).toHaveBeenCalledWith({ meetings: [], warning: null });
  });
});

it('avisa a transcrição aberta quando ela fica pronta ou o áudio é apagado, e não a cada passo', async () => {
  const touched = async (before: MeetingSummary, next: MeetingSummary) => {
    const p = panel([before], [next]);
    const spy = vi.spyOn(p.nav, 'touched');
    p.nav.reading.set({ projectId: 'projeto', meetingId: 'a', at: null, text: null, seq: 1 });
    await p.load();
    return spy.mock.calls.length;
  };
  expect(await touched(meeting('a', 'transcrevendo'), meeting('a'))).toBe(1);
  expect(await touched(meeting('a'), { ...meeting('a'), audio: [] })).toBe(1);
  expect(await touched(meeting('a', 'na-fila'), meeting('a', 'transcrevendo'))).toBe(0);
});

it('clicar em outra reunião na lista pergunta antes de perder o que a aberta tem por salvar', async () => {
  const nav = new MeetingNav();
  const open = (id: string) => MeetingsPanel.prototype['open'].call({ nav, projectId: () => 'projeto' }, meeting(id));
  open('a');
  let answer!: (discard: boolean) => void;
  nav.guard = () => new Promise<boolean>((resolve) => (answer = resolve));
  open('b');
  expect(nav.reading()?.meetingId).toBe('a');
  answer(false);
  await Promise.resolve();
  expect(nav.reading()?.meetingId).toBe('a');
  open('b');
  answer(true);
  await Promise.resolve();
  expect(nav.reading()?.meetingId).toBe('b');
});

it('começar a gravar não espera as preferências: sair da tela nesse meio-tempo fecharia o áudio', () => {
  const start = vi.fn(async () => {});
  const state = {
    api: { meetings: { prefs: () => new Promise(() => {}) } },
    rec: { start },
    projectId: () => 'projeto',
    mode: () => 'online',
    headphones: () => true,
    micId: () => null,
    mics: () => [],
  };
  void MeetingsPanel.prototype['start'].call(state as never);
  expect(start).toHaveBeenCalledExactlyOnceWith('projeto', 'online', true, 'Padrão do Windows');
});

it('sair da tela antes de as preferências chegarem não abre o microfone', async () => {
  let answer!: (prefs: unknown) => void;
  const open = vi.fn();
  const state = {
    api: { meetings: { prefs: () => new Promise((resolve) => (answer = resolve)) } },
    rec: { open },
    error: signal(null),
    visit: {},
  };
  const preparing = MeetingsPanel.prototype['prepare'].call(state as never);
  state.visit = {};
  answer({ mode: 'online', micId: null, headphones: false });
  await preparing;
  expect(open).not.toHaveBeenCalled();
});

it('apagado o áudio, o botão de ações some e o foco do teclado vai para a reunião', async () => {
  const confirm = new Confirm();
  const focus = vi.fn();
  const body = {};
  vi.stubGlobal('document', { activeElement: body, body });
  vi.stubGlobal('requestAnimationFrame', (run: () => void) => run());
  const querySelector = vi.fn(() => ({ focus }));
  const state = {
    confirm,
    api: { meetings: { deleteAudio: vi.fn(async () => {}) } },
    visit: {},
    projectId: signal('A'),
    error: signal<string | null>(null),
    refresh: vi.fn(),
    host: { nativeElement: { querySelector } },
  };
  const done = MeetingsPanel.prototype['deleteAudio'].call(state, meeting('2026-12-17-1430'));
  confirm.answer(true);
  await done;
  expect(querySelector).toHaveBeenCalledWith('[data-meeting="2026-12-17-1430"]:enabled, [data-testid="new-recording"]');
  expect(focus).toHaveBeenCalled();
  vi.unstubAllGlobals();
});
