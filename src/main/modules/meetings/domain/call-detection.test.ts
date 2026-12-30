import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CALL_GRACE_MS, isCallProgram, observeCalls, parseMicrophoneUse, type CallState, type MicrophoneUse } from './call-detection';

// Saída de `reg query ...\ConsentStore\microphone /s`, com os programas trocados por exemplos.
const sample = readFileSync(join(__dirname, '__amostras__', 'reg-microfone.txt'), 'latin1');
const ROOT = 'HKEY_CURRENT_USER\\Software\\Microsoft\\Windows\\CurrentVersion\\CapabilityAccessManager\\ConsentStore\\microphone';
const NOW = Date.parse('2026-12-29T12:00:00Z');
const filetime = (ms: number) => `0x${((BigInt(ms) + 11_644_473_600_000n) * 10_000n).toString(16)}`;

function output(...entries: { key: string; start?: number; stop?: number }[]): string {
  return [
    ROOT,
    '    Value    REG_SZ    Allow',
    '',
    ...entries.flatMap(({ key, start, stop }) => [
      `${ROOT}\\${key}`,
      ...(start === undefined ? [] : [`    LastUsedTimeStart    REG_QWORD    ${start ? filetime(start) : '0x0'}`]),
      ...(stop === undefined ? [] : [`    LastUsedTimeStop    REG_QWORD    ${stop ? filetime(stop) : '0x0'}`]),
      '',
    ]),
  ].join('\r\n');
}

const TEAMS = 'MSTeams_8wekyb3d8bbwe';
const CHROME = 'NonPackaged\\C:#Program Files#Google#Chrome#Application#chrome.exe';
const DISCORD = 'NonPackaged\\C:#Users#ana#AppData#Local#Discord#app-1.0.9255#Discord.exe';
const inUse = (key: string, start = NOW - 1000) => ({ key, start, stop: 0 });

describe('parseMicrophoneUse', () => {
  it('lê a amostra: só quem está em uso, empacotado ou não, com acento no caminho', () => {
    const apps = parseMicrophoneUse(sample, NOW)
      ?.filter((u) => u.stoppedAt === null)
      .map((u) => u.app);
    expect(apps).toHaveLength(2);
    expect(apps?.[0]).toBe(TEAMS);
    expect(apps?.[1]).toMatch(/^NonPackaged\\C:#Users#Jo.+#AppData#Local#Zoom#bin#Zoom\.exe$/);
    expect(apps?.every(isCallProgram)).toBe(true);
  });

  it('em uso é início diferente de zero e fim igual a zero; quem parou traz a hora', () => {
    const text = output(
      inUse(TEAMS),
      { key: CHROME, start: NOW - 5000, stop: NOW - 1000 },
      { key: 'A_1', start: 0, stop: 0 },
      { key: 'B_1', start: NOW },
      { key: 'C_1' },
    );
    expect(parseMicrophoneUse(text, NOW)).toEqual([
      { app: TEAMS, startedAt: NOW - 1000, stoppedAt: null },
      { app: CHROME, startedAt: NOW - 5000, stoppedAt: NOW - 1000 },
    ]);
  });

  it('ignora um "em uso" de mais de 12 horas, que sobrou de uma queda', () => {
    expect(parseMicrophoneUse(output(inUse(TEAMS, NOW - 13 * 3_600_000)), NOW)).toEqual([]);
  });

  it('uma saída sem a chave do microfone é falha, não silêncio', () => {
    expect(parseMicrophoneUse('', NOW)).toBeNull();
    expect(parseMicrophoneUse('ERRO: O sistema não pôde localizar a chave.', NOW)).toBeNull();
  });

  it('aguenta lixo: valor sem chave, número enorme e linha cortada', () => {
    const text = `    LastUsedTimeStop    REG_QWORD    0x0\r\n${ROOT}\r\n${ROOT}\\${TEAMS}\r\n    LastUsedTimeStart    REG_QWORD    0x${'f'.repeat(400)}\r\n    LastUsedTimeStop    REG_QWORD    0x0\r\n${ROOT}\\${CHROME}\r\n    LastUsedTimeStart    REG_QW`;
    expect(parseMicrophoneUse(text, NOW)).toEqual([]);
  });
});

describe('isCallProgram', () => {
  it.each([
    'MSTeams_8wekyb3d8bbwe',
    'MicrosoftTeams_8wekyb3d8bbwe',
    '91750D7E.Slack_8she8kybcnzg4',
    '5319275A.WhatsAppDesktop_cv1g1gvanyjgm',
    'NonPackaged\\C:#x#ms-teams.exe',
    'NonPackaged\\C:#x#Teams.exe',
    'NonPackaged\\C:#x#Zoom.exe',
    'NonPackaged\\C:#x#CiscoCollabHost.exe',
    'NonPackaged\\C:#x#slack.exe',
    'NonPackaged\\C:#x#Discord.exe',
    'NonPackaged\\C:#x#WhatsApp.exe',
    CHROME,
    'NonPackaged\\C:#x#msedge.exe',
    'NonPackaged\\C:#x#firefox.exe',
    'NonPackaged\\C:#x#brave.exe',
    'NonPackaged\\C:#x#opera.exe',
  ])('conhece %s', (app) => expect(isCallProgram(app)).toBe(true));

  it.each([
    'Microsoft.WindowsSoundRecorder_8wekyb3d8bbwe',
    'NonPackaged\\C:#x#Lintel.exe',
    'NonPackaged\\C:#x#electron.exe',
    'NonPackaged\\C:#x#zoomit.exe',
    'NonPackaged\\C:#x#notchrome.exe',
    'NonPackaged\\C:#chrome.exe#gravador.exe',
    'MSTeams_outro',
    'Evil.chrome.exe_1',
    'NonPackaged',
  ])('não conhece %s', (app) => expect(isCallProgram(app)).toBe(false));
});

/** Um registro falso, lido em horas escolhidas: cada trecho é [programa, início, fim], em segundos. */
function watch(spans: [app: string, start: number, stop?: number][], readings: number[]): number[] {
  let state: CallState | null = null;
  return readings.filter((at) => {
    const last = new Map<string, MicrophoneUse>();
    for (const [app, start, stop = Infinity] of spans) {
      if (start <= at) last.set(app, { app, startedAt: start * 1000, stoppedAt: stop <= at ? stop * 1000 : null });
    }
    const next = observeCalls(state, [...last.values()], at * 1000);
    state = next.state;
    return next.started;
  });
}

/** Uma leitura a cada 10 s, dizendo quem está com o microfone em cada uma, e em quais houve aviso. */
function run(readings: string[][]): number[] {
  const spans: [string, number, number][] = [];
  for (const app of new Set(readings.flat())) {
    readings.forEach((apps, i) => {
      if (!apps.includes(app)) return;
      if (i > 0 && readings[i - 1]?.includes(app)) spans.at(-1)![2] = (i + 1) * 10;
      else spans.push([app, i * 10, (i + 1) * 10]);
    });
  }
  return watch(
    spans,
    readings.map((_, i) => i * 10),
  ).map((at) => at / 10);
}

describe('observeCalls', () => {
  it('avisa na transição de não usar para usar, uma vez', () => {
    expect(run([[], [TEAMS], [TEAMS], [TEAMS]])).toEqual([1]);
  });

  it('não avisa o que já estava em uso na primeira leitura', () => {
    expect(run([[TEAMS], [TEAMS]])).toEqual([]);
  });

  it('uma piscada dentro da carência não repete; depois dela, é outra chamada', () => {
    expect(CALL_GRACE_MS).toBe(30_000);
    expect(run([[], [TEAMS], [], [TEAMS]])).toEqual([1]);
    expect(run([[], [TEAMS], [], [], [], [TEAMS]])).toEqual([1, 5]);
  });

  it('a chamada que já estava em curso pisca sem avisar', () => {
    expect(run([[TEAMS], [], [TEAMS]])).toEqual([]);
  });

  it('dois programas na mesma hora, ou com segundos de diferença, dão um aviso', () => {
    expect(run([[], [TEAMS, CHROME]])).toEqual([1]);
    expect(run([[], [TEAMS], [TEAMS, CHROME], [CHROME]])).toEqual([1]);
  });

  it('um programa em uso, antes ou depois de ligar, não cala o aviso de outro', () => {
    expect(run([[CHROME], [CHROME, TEAMS]])).toEqual([1]);
    // Discord aberto a tarde toda, com duas chamadas do Teams no meio.
    const every10s = Array.from({ length: 1200 }, (_, i) => i * 10);
    expect(
      watch(
        [
          [DISCORD, 300],
          [TEAMS, 3600, 5400],
          [TEAMS, 9000, 9600],
        ],
        every10s,
      ),
    ).toEqual([300, 3600, 9000]);
  });

  it('a carência conta o tempo que o microfone ficou livre, não o intervalo entre as leituras', () => {
    for (let offset = 0; offset < 10; offset++) {
      const readings = Array.from({ length: 20 }, (_, i) => offset + i * 10.163);
      const calls = (free: number) =>
        watch(
          [
            [TEAMS, 40, 60],
            [TEAMS, 60 + free],
          ],
          readings,
        ).length;
      expect(calls(29)).toBe(1);
      expect(calls(30)).toBe(2);
    }
  });

  it('o relógio do Windows voltar não cala os avisos seguintes', () => {
    const at = (state: CallState | null, uses: Omit<MicrophoneUse, 'app'>[], now: number) =>
      observeCalls(
        state,
        uses.map((u) => ({ app: TEAMS, ...u })),
        now,
      );
    let { state } = at(null, [], 3_600_000);
    ({ state } = at(state, [{ startedAt: 3_605_000, stoppedAt: null }], 3_610_000));
    ({ state } = at(state, [{ startedAt: 3_605_000, stoppedAt: 3_615_000 }], 3_620_000));
    // Uma hora para trás, e a chamada seguinte começa 30 s depois.
    ({ state } = at(state, [{ startedAt: 3_605_000, stoppedAt: 3_615_000 }], 20_000));
    expect(at(state, [{ startedAt: 50_000, stoppedAt: null }], 51_000).started).toBe(true);
  });

  it('próprio app e programa desconhecido não contam', () => {
    expect(run([[], ['NonPackaged\\C:#x#Lintel.exe', 'Microsoft.WindowsSoundRecorder_8wekyb3d8bbwe'], [TEAMS]])).toEqual([2]);
  });
});

describe('observeCalls: horas do registro', () => {
  const every10s = (to: number) => Array.from({ length: to / 10 + 1 }, (_, i) => i * 10);

  it('uma piscada que começa e termina entre duas leituras renova a carência', () => {
    // Solta em 61, pisca de 72 a 78 sem ninguém ler, volta em 95: 17 s livre.
    expect(
      watch(
        [
          [TEAMS, 5, 61],
          [TEAMS, 72, 78],
          [TEAMS, 95],
        ],
        every10s(120),
      ),
    ).toEqual([10]);
  });

  it('um uso curto que nenhuma leitura viu não cala a chamada que vem logo depois', () => {
    // Bem depois da primeira chamada, abre por 5 s sem ninguém ler e entra na reunião 8 s mais tarde.
    expect(
      watch(
        [
          [TEAMS, 5, 61],
          [TEAMS, 1002, 1007],
          [TEAMS, 1015],
        ],
        every10s(1100),
      ),
    ).toEqual([10, 1020]);
  });

  it('um uso de mais de 12 horas que pisca por 5 s não avisa de novo, se uma leitura vê a pausa', () => {
    const H = 3_600_000;
    const steps: [at: number, start: number, stop: number][] = [
      [10_000, 5_000, 0],
      [12 * H + 10_000, 5_000, 0],
      [13 * H + 4_000, 5_000, 13 * H + 1_000],
      [13 * H + 14_000, 13 * H + 6_000, 0],
    ];
    let { state } = observeCalls(null, [], NOW);
    const notified = steps.filter(([at, start, stop]) => {
      const now = NOW + at;
      const uses = parseMicrophoneUse(output({ key: TEAMS, start: NOW + start, stop: stop && NOW + stop }), now)!;
      const next = observeCalls(state, uses, now);
      state = next.state;
      return next.started;
    });
    expect(notified.map(([at]) => at)).toEqual([10_000]);
  });

  it('a diferença entre dois programas conta pelo início de cada um, não pela hora da leitura', () => {
    const two = (first: number, second: number, readings: number[]) =>
      watch(
        [
          [TEAMS, first],
          [CHROME, second],
        ],
        readings,
      ).length;
    const drifting = Array.from({ length: 6 }, (_, i) => i * 10.163);
    expect.soft(two(9, 14, [0, 10, 45]), '5 s, com consultas que falharam no meio').toBe(1);
    expect.soft(two(10.1, 40, drifting), '29,9 s').toBe(1);
    expect.soft(two(0.1, 30.2, drifting), '30,1 s').toBe(2);
  });

  it('a carência vira outra chamada exatamente em 30 s', () => {
    const calls = (free: number) =>
      watch(
        [
          [TEAMS, 5, 61],
          [TEAMS, 61 + free],
        ],
        every10s(120),
      ).length;
    expect(calls(29.999)).toBe(1);
    expect(calls(30)).toBe(2);
  });

  it('um programa que some do registro e volta com o mesmo início não avisa', () => {
    const use = { app: TEAMS, startedAt: 5_000, stoppedAt: null };
    let state: CallState | null = null;
    const notified = [[], [use], [], [], [], [], [use]].map((uses, i) => {
      const next = observeCalls(state, uses, i * 10_000);
      state = next.state;
      return next.started;
    });
    expect(notified.flatMap((started, i) => (started ? [i] : []))).toEqual([1]);
  });

  it('com o relógio atrasado, a carência não anda junto com as leituras', () => {
    const stopped = { app: TEAMS, startedAt: 3_605_000, stoppedAt: 3_615_000 };
    let { state } = observeCalls(null, [], 3_600_000);
    ({ state } = observeCalls(state, [{ ...stopped, stoppedAt: null }], 3_610_000));
    ({ state } = observeCalls(state, [stopped], 3_620_000));
    for (const now of [20_000, 30_000, 40_000, 50_000]) ({ state } = observeCalls(state, [stopped], now));
    expect(observeCalls(state, [{ app: TEAMS, startedAt: 55_000, stoppedAt: null }], 60_000).started).toBe(true);
  });
});
