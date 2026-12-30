import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FsMeetingFiles } from '../adapters/fs-meeting-files';
import { MemoryVoiceStore } from '../adapters/memory-voice-store';
import { MAX_RECORDING_SECONDS, recordingError } from '../domain/audio-import';
import { meetingKey } from '../domain/speakers';
import type { MeetingsDeps } from '../ports';
import { chooseRecording } from './choose-recording';
import { cancelRecordingImport, importRecording } from './import-recording';
import { listMeetings } from './list-meetings';
import { meetingInProgress } from './meeting-in-progress';
import { recoverRecordings } from './recover-recordings';

const START = new Date(2026, 11, 20, 14, 30);
const ID = '2026-12-20-1430';
/** Um bloco de um segundo, como o decodificador entrega. */
const SECOND = new Uint8Array(32_000).fill(1);

describe('importar gravação', () => {
  let root: string;
  let commits: [string[], string][];
  let jobs: unknown[];
  let files: FsMeetingFiles;
  let deps: MeetingsDeps;
  let chosen: string | null;
  /** O cabeçalho do arquivo escolhido. */
  let seconds: number | null;
  /** O que a decodificação faz. */
  let decode: MeetingsDeps['audioDecoding']['decode'];

  const blocks = (n: number, header: number | null = n): MeetingsDeps['audioDecoding']['decode'] =>
    async (_path, onPcm) => {
      for (let i = 0; i < n; i++) await onPcm(SECOND);
      return { seconds: header };
    };

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'lintel-gravacao-'));
    commits = [];
    jobs = [];
    chosen = 'C:/fora/entrevista.m4a';
    seconds = 3;
    decode = blocks(3);
    files = new FsMeetingFiles();
    deps = {
      files,
      recordingFile: { choose: async () => (chosen ? { name: 'entrevista.m4a', modifiedAt: START.toISOString(), path: chosen } : null) },
      audioDecoding: { probe: async () => ({ seconds }), decode: (...args: Parameters<typeof decode>) => decode(...args) },
      pendingRecordings: new Map(),
      recordingImport: { current: null },
      pendingImports: new Map(),
      projectDir: () => root,
      projectDirs: () => [root],
      git: { commit: async (_dir: string, paths: string[], message: string) => void commits.push([paths, message]) },
      transcripts: { latest: () => null, enqueue: (job: unknown) => void jobs.push(job) },
      recordings: new Map(),
      voices: new MemoryVoiceStore(),
      clock: { now: () => START },
    } as unknown as MeetingsDeps;
  });
  afterEach(() => rmSync(root, { recursive: true, force: true }));

  const meetingsDir = () => join(root, 'reunioes');
  const folders = () => (existsSync(meetingsDir()) ? readdirSync(meetingsDir()) : []);
  const run = async (progress?: (fraction: number) => void) => {
    await chooseRecording(deps, 'p');
    return importRecording(deps, 'p', START.toISOString(), progress);
  };

  it('cria a reunião presencial de uma trilha, faz o commit e põe na fila', async () => {
    expect(await chooseRecording(deps, 'p')).toEqual({ fileName: 'entrevista.m4a', modifiedAt: START.toISOString() });
    const progress: number[] = [];
    const result = await importRecording(deps, 'p', START.toISOString(), (f) => progress.push(f));

    expect(result).toMatchObject({
      warning: null,
      meetings: [{ id: ID, mode: 'presencial', durationSec: 3, audio: ['mic'], importedFrom: 'audio' }],
    });
    expect(readdirSync(join(meetingsDir(), ID)).sort()).toEqual(['meta.yaml', 'mic.wav']);
    const wav = readFileSync(join(meetingsDir(), ID, 'mic.wav'));
    expect(wav.length).toBe(44 + 3 * 32_000);
    expect(wav.readUInt32LE(40)).toBe(3 * 32_000);
    expect((await files.readMeta(join(meetingsDir(), ID)))?.importedFrom).toBe('audio');
    expect(commits).toEqual([[[`reunioes/${ID}`], `reunioes: importa a gravação ${ID}`]]);
    expect(jobs).toEqual([{ projectDir: root, meetingId: ID }]);
    expect(progress.at(-1)).toBe(1);
  });

  it('apaga as vozes que sobraram de uma reunião antiga com o mesmo id', async () => {
    deps.voices.saveClusters(meetingKey(root, ID), [{ speaker: 'mic:0', channel: 'microfone', model: 'm', centroid: [1] }]);
    await run();
    expect(deps.voices.clusters(meetingKey(root, ID))).toEqual([]);
  });

  it('usa outra pasta quando o minuto já tem reunião', async () => {
    await run();
    await run();
    expect((await listMeetings(deps, 'p')).map((m) => m.id).sort()).toEqual([ID, `${ID}-2`]);
  });

  it('não cria nada quando a escolha é cancelada ou o cabeçalho é recusado', async () => {
    chosen = null;
    expect(await chooseRecording(deps, 'p')).toBeNull();
    chosen = 'C:/x.mp4';
    deps.audioDecoding.probe = () => Promise.reject(recordingError('sem-audio'));
    await expect(chooseRecording(deps, 'p')).rejects.toThrow(/não tem trilha de áudio/);
    deps.audioDecoding.probe = async () => ({ seconds: MAX_RECORDING_SECONDS + 1 });
    await expect(chooseRecording(deps, 'p')).rejects.toThrow(/passa de 8 horas/);
    await expect(importRecording(deps, 'p', START.toISOString())).rejects.toThrow(/Escolha o arquivo/);
    expect(folders()).toEqual([]);
  });

  it('um segundo clique não cria a reunião duas vezes', async () => {
    await chooseRecording(deps, 'p');
    const [first, second] = await Promise.allSettled([
      importRecording(deps, 'p', START.toISOString()),
      importRecording(deps, 'p', START.toISOString()),
    ]);
    expect(first.status).toBe('fulfilled');
    expect(second).toMatchObject({ status: 'rejected', reason: { message: 'Escolha o arquivo de novo.' } });
    expect(folders()).toEqual([ID]);
    expect(jobs).toHaveLength(1);
  });

  it('uma importação por vez, mesmo de projetos diferentes', async () => {
    await chooseRecording(deps, 'p');
    await chooseRecording(deps, 'q');
    const first = importRecording(deps, 'p', START.toISOString());
    await expect(importRecording(deps, 'q', START.toISOString())).rejects.toThrow(/outra gravação/);
    await first;
    await expect(importRecording(deps, 'q', START.toISOString())).resolves.toMatchObject({ warning: null });
  });

  it('avisa que o projeto está ocupado enquanto importa', async () => {
    let during: string | null = null;
    decode = async (_path, onPcm) => {
      during = await meetingInProgress(deps, root);
      await onPcm(SECOND);
      return { seconds: 1 };
    };
    await run();
    expect(during).toBe('importando');
    expect(await meetingInProgress(deps, root)).toBeNull();
  });

  it.each([
    ['sem nenhuma amostra', blocks(0, null), /nenhum som/],
    ['corrompido', (async () => Promise.reject(recordingError('corrompido'))) as MeetingsDeps['audioDecoding']['decode'], /danificado/],
    ['cortado no meio, sem erro do decodificador', blocks(10, 60), /danificado ou incompleto/],
  ])('arquivo %s não deixa nada', async (_name, fake, message) => {
    decode = fake;
    await expect(run()).rejects.toThrow(message);
    expect(folders()).toEqual([]);
    expect(commits).toEqual([]);
    expect(jobs).toEqual([]);
  });

  it('aceita a diferença pequena entre o cabeçalho e o que foi decodificado', async () => {
    decode = blocks(99, 100);
    await expect(run()).resolves.toMatchObject({ meetings: [{ durationSec: 99 }] });
  });

  it('cancelar no meio não deixa reunião nem áudio, e libera a próxima', async () => {
    decode = async (_path, onPcm, signal) => {
      await onPcm(SECOND);
      cancelRecordingImport(deps);
      signal.throwIfAborted();
      return { seconds: 3 };
    };
    expect(await run()).toBeNull();
    expect(folders()).toEqual([]);
    expect(commits).toEqual([]);
    expect(deps.recordingImport.current).toBeNull();
  });

  it('quem cancela só é liberado depois que a sobra saiu (é o que o app espera para fechar)', async () => {
    let leftovers: string[] | null = null;
    decode = async (_path, onPcm, signal) => {
      await onPcm(SECOND);
      void cancelRecordingImport(deps).then(() => (leftovers = folders()));
      signal.throwIfAborted();
      return { seconds: 1 };
    };
    await run();
    expect(leftovers).toEqual([]);
  });

  it('cancelar depois do último bloco ainda cancela', async () => {
    decode = async (_path, onPcm) => {
      await onPcm(SECOND);
      cancelRecordingImport(deps);
      return { seconds: 1 };
    };
    expect(await run()).toBeNull();
    expect(folders()).toEqual([]);
  });

  it('disco cheio no meio vira mensagem clara, não deixa nada e dá para tentar de novo', async () => {
    const openTrack = files.openTrack.bind(files);
    files.openTrack = async (path) => {
      const writer = await openTrack(path);
      writer.append = () => Promise.reject(Object.assign(new Error('ENOSPC: no space left'), { code: 'ENOSPC' }));
      return writer;
    };
    await expect(run()).rejects.toThrow(/Sem espaço em disco/);
    expect(folders()).toEqual([]);
    files.openTrack = openTrack;
    await expect(importRecording(deps, 'p', START.toISOString())).resolves.toMatchObject({ warning: null });
  });

  it('recusa antes de decodificar quando o disco não comporta o WAV', async () => {
    seconds = 3600;
    files.freeBytes = async () => 100_000_000;
    let decoded = false;
    decode = async () => {
      decoded = true;
      return { seconds };
    };
    await expect(run()).rejects.toThrow(/Sem espaço em disco/);
    expect(decoded).toBe(false);
    expect(folders()).toEqual([]);
  });

  it('não deixa nada quando a ficha não grava', async () => {
    files.writeMeta = () => Promise.reject(new Error('EPERM'));
    await expect(run()).rejects.toThrow('EPERM');
    expect(folders()).toEqual([]);
  });

  it('commit ou fila que falham viram aviso, não erro', async () => {
    deps.git.commit = () => Promise.reject(new Error('index.lock'));
    deps.transcripts.enqueue = () => {
      throw new Error('database is locked');
    };
    const result = await run();
    expect(result?.meetings).toHaveLength(1);
    expect(result?.warning).toMatch(/Não importe de novo.*index\.lock.*Transcrever.*database is locked/);
  });

  it('lista que falha não vira erro', async () => {
    decode = async (_path, onPcm) => {
      await onPcm(SECOND);
      files.folders = () => Promise.reject(new Error('pasta presa'));
      return { seconds: 1 };
    };
    await expect(run()).resolves.toMatchObject({ meetings: [], warning: expect.stringMatching(/Não importe de novo/) });
  });

  it('a troca do projeto ativo no meio não muda o destino', async () => {
    const other = mkdtempSync(join(tmpdir(), 'lintel-outro-'));
    try {
      let dir = root;
      deps.projectDir = () => dir;
      decode = async (_path, onPcm) => {
        dir = other;
        await onPcm(SECOND);
        return { seconds: 1 };
      };
      await run();
      expect(folders()).toEqual([ID]);
      expect(readdirSync(other)).toEqual([]);
    } finally {
      rmSync(other, { recursive: true, force: true });
    }
  });

  it('o app fechado no meio: a próxima abertura tira a sobra', async () => {
    const dir = join(meetingsDir(), ID);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'importacao.part'), '');
    writeFileSync(join(dir, 'mic.wav'), new Uint8Array(1000));
    expect(await recoverRecordings(deps)).toEqual([]);
    expect(folders()).toEqual([]);
  });

  it('a marca que sobrou numa reunião inteira sai sem levar a reunião', async () => {
    await run();
    writeFileSync(join(meetingsDir(), ID, 'importacao.part'), '');
    await recoverRecordings(deps);
    expect(readdirSync(join(meetingsDir(), ID)).sort()).toEqual(['meta.yaml', 'mic.wav']);
  });
});
