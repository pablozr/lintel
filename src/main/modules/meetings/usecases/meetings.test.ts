import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { RecordingPrefs } from '../../../../shared/contracts';
import { FsMeetingFiles } from '../adapters/fs-meeting-files';
import { headerDataBytes } from '../domain/wav';
import type { MeetingsDeps } from '../ports';
import { appendAudioChunk } from './append-audio-chunk';
import { deleteMeetingAudio } from './delete-meeting-audio';
import { listMeetings } from './list-meetings';
import { recoverRecordings } from './recover-recordings';
import { startRecording } from './start-recording';
import { stopRecording } from './stop-recording';

/** Um segundo de áudio a 16 kHz, 16 bits. */
const SECOND = new Uint8Array(32_000).fill(1).buffer;

let root: string;
let deps: MeetingsDeps;
let commits: { paths: readonly string[]; message: string }[];
let prefs: RecordingPrefs;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'lintel-meetings-'));
  commits = [];
  prefs = { mode: 'online', micId: null, headphones: false };
  deps = {
    files: new FsMeetingFiles(),
    git: { commit: async (_dir, paths, message) => void commits.push({ paths, message }) },
    projectDir: () => root,
    projectDirs: () => [root],
    prefs: { get: () => prefs, set: (next) => (prefs = next) },
    recordings: new Map(),
    clock: { now: () => new Date(2026, 11, 17, 14, 30) },
  };
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

const start = (mode: 'online' | 'presencial' = 'online') =>
  startRecording(deps, { projectId: 'p', mode, headphones: true, micLabel: 'Microfone USB' });

const header = (path: string) => headerDataBytes(new Uint8Array(readFileSync(path).subarray(0, 44)));

describe('gravação', () => {
  it('grava as duas trilhas, fecha a ficha e faz o commit da pasta', async () => {
    const meeting = await start();
    expect(meeting.id).toBe('2026-12-17-1430');
    for (let i = 0; i < 3; i++)
      await appendAudioChunk(deps, { meetingId: meeting.id, sampleIndex: i * 16_000, perfNow: i * 1000, mic: SECOND, sistema: SECOND });
    const dir = join(root, 'reunioes', meeting.id);
    // Durante a gravação o cabeçalho já acompanha o arquivo.
    expect(header(join(dir, 'mic.wav'))).toBe(96_000);

    const done = await stopRecording(deps, { meetingId: meeting.id, notes: [{ at: 2, text: 'prazo é março' }] });
    expect(done.durationSec).toBe(3);
    expect(done.audio).toEqual(['mic', 'sistema']);
    expect(statSync(join(dir, 'sistema.wav')).size).toBe(44 + 96_000);
    expect(readFileSync(join(dir, 'notas.md'), 'utf8')).toContain('`00:02` prazo é março');
    expect(JSON.parse(readFileSync(join(dir, 'captura.json'), 'utf8')).pedacos).toHaveLength(3);
    expect(commits).toEqual([{ paths: ['reunioes/2026-12-17-1430'], message: 'reunioes: grava 2026-12-17-1430' }]);
    expect(deps.recordings.size).toBe(0);
  });

  it('presencial não cria a trilha do sistema e não aceita duas gravações juntas', async () => {
    const meeting = await start('presencial');
    await expect(start()).rejects.toThrow('Já há uma gravação');
    await appendAudioChunk(deps, { meetingId: meeting.id, sampleIndex: 0, perfNow: 0, mic: SECOND, sistema: null });
    const done = await stopRecording(deps, { meetingId: meeting.id, notes: [] });
    expect(done.audio).toEqual(['mic']);
    expect(existsSync(join(root, 'reunioes', meeting.id, 'notas.md'))).toBe(false);
  });

  it('uma segunda reunião no mesmo minuto ganha sufixo e a lista vem da mais nova', async () => {
    const first = await start();
    await stopRecording(deps, { meetingId: first.id, notes: [] });
    deps.clock = { now: () => new Date(2026, 11, 17, 14, 30, 40) };
    const second = await start();
    await stopRecording(deps, { meetingId: second.id, notes: [] });
    expect((await listMeetings(deps, 'p')).map((m) => m.id)).toEqual(['2026-12-17-1430-2', '2026-12-17-1430']);
  });

  it('apagar o áudio mantém ficha e notas', async () => {
    const meeting = await start();
    await appendAudioChunk(deps, { meetingId: meeting.id, sampleIndex: 0, perfNow: 0, mic: SECOND, sistema: SECOND });
    await stopRecording(deps, { meetingId: meeting.id, notes: [{ at: 0, text: 'oi' }] });
    const [after] = await deleteMeetingAudio(deps, 'p', meeting.id);
    expect(after?.audio).toEqual([]);
    expect(after?.durationSec).toBe(1);
    expect(existsSync(join(root, 'reunioes', meeting.id, 'notas.md'))).toBe(true);
    await expect(deleteMeetingAudio(deps, 'p', '../fora')).rejects.toThrow('inválida');
  });
});

describe('queda no meio da gravação', () => {
  it('ao reabrir, acerta o cabeçalho pelo tamanho e fecha a ficha como interrompida', async () => {
    const meeting = await start();
    await appendAudioChunk(deps, { meetingId: meeting.id, sampleIndex: 0, perfNow: 0, mic: SECOND, sistema: SECOND });
    const mic = join(root, 'reunioes', meeting.id, 'mic.wav');
    // O app caiu depois de escrever mais meio segundo e antes de atualizar o cabeçalho.
    writeFileSync(mic, new Uint8Array(16_001), { flag: 'a' });
    deps.recordings.clear();

    expect(await recoverRecordings(deps)).toEqual([meeting.id]);
    expect(header(mic)).toBe(48_000);
    expect(statSync(mic).size).toBe(44 + 48_000);
    const [recovered] = await listMeetings(deps, 'p');
    expect(recovered).toMatchObject({ interrupted: true, durationSec: 1.5, endedAt: expect.any(String) });
    expect(commits.at(-1)?.message).toBe(`reunioes: recupera ${meeting.id}, gravação interrompida`);
    // Já fechada: abrir de novo não mexe.
    expect(await recoverRecordings(deps)).toEqual([]);
  });
});
