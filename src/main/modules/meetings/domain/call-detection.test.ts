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
const inUse = (key: string, start = NOW - 1000) => ({ key, start, stop: 0 });
const use = (app: string): MicrophoneUse => ({ app, startedAt: NOW - 1000 });

describe('parseMicrophoneUse', () => {
  it('lê a amostra: só quem está em uso, empacotado ou não, com acento no caminho', () => {
    const apps = parseMicrophoneUse(sample, NOW)?.map((u) => u.app);
    expect(apps).toHaveLength(2);
    expect(apps?.[0]).toBe(TEAMS);
    expect(apps?.[1]).toMatch(/^NonPackaged\\C:#Users#Jo.+#AppData#Local#Zoom#bin#Zoom\.exe$/);
    expect(apps?.every(isCallProgram)).toBe(true);
  });

  it('em uso é início diferente de zero e fim igual a zero', () => {
    const text = output(
      inUse(TEAMS),
      { key: CHROME, start: NOW - 5000, stop: NOW - 1000 },
      { key: 'A_1', start: 0, stop: 0 },
      { key: 'B_1', start: NOW },
      { key: 'C_1' },
    );
    expect(parseMicrophoneUse(text, NOW)).toEqual([{ app: TEAMS, startedAt: NOW - 1000 }]);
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

/** Passa leituras pela regra, uma a cada 10 s, e diz em quais ela avisou. */
function run(readings: string[][], step = 10_000): number[] {
  let state: CallState | null = null;
  const notified: number[] = [];
  readings.forEach((apps, i) => {
    const next = observeCalls(state, apps.map(use), i * step);
    state = next.state;
    if (next.started) notified.push(i);
  });
  return notified;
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

  it('dois programas ao mesmo tempo dão um aviso', () => {
    expect(run([[], [TEAMS, CHROME]])).toEqual([1]);
    expect(run([[], [TEAMS], [TEAMS, CHROME], [CHROME]])).toEqual([1]);
  });

  it('um programa preso em uso desde antes não impede o aviso de outro', () => {
    expect(run([[CHROME], [CHROME, TEAMS]])).toEqual([1]);
  });

  it('o relógio do Windows voltar não cala os avisos seguintes', () => {
    const at = (state: CallState | null, apps: string[], now: number) => observeCalls(state, apps.map(use), now);
    let { state } = at(null, [], 3_600_000);
    ({ state } = at(state, [TEAMS], 3_610_000));
    ({ state } = at(state, [], 3_620_000));
    // Uma hora para trás, e a chamada seguinte começa 30 s depois.
    ({ state } = at(state, [], 20_000));
    expect(at(state, [TEAMS], 50_000).started).toBe(true);
  });

  it('próprio app e programa desconhecido não contam', () => {
    expect(run([[], ['NonPackaged\\C:#x#Lintel.exe', 'Microsoft.WindowsSoundRecorder_8wekyb3d8bbwe'], [TEAMS]])).toEqual([2]);
  });
});
