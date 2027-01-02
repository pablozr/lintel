import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FsMeetingFiles } from '../adapters/fs-meeting-files';
import { MemoryVoiceStore } from '../adapters/memory-voice-store';
import { MAX_RECORDING_SECONDS, recordingError } from '../domain/audio-import';
import { meetingKey } from '../domain/speakers';
import type { MeetingsDeps } from '../ports';
import { chooseRecording } from './choose-recording';
import { cancelRecordingImport, importRecording } from './import-recording';
import { importTranscript } from './import-transcript';
import { listMeetings } from './list-meetings';
import { meetingInProgress } from './meeting-in-progress';
import { recoverRecordings } from './recover-recordings';
import { startRecording } from './start-recording';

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
      git: { commit: async (_dir: string, paths: string[], message: string) => void commits.push([paths, message]), retry: async () => false },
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

  it('avisa do arquivo que parece incompleto, e deixa importar', async () => {
    deps.recordingFile = { choose: async () => ({ name: 'a.wav', modifiedAt: START.toISOString(), path: 'C:/a.wav', truncated: true }) };
    expect(await chooseRecording(deps, 'p')).toMatchObject({ warning: expect.stringMatching(/parece incompleto/) });
    await expect(importRecording(deps, 'p', START.toISOString())).resolves.toMatchObject({ warning: null });
  });

  it('avisa, sem alarmar, quando não dá para saber a duração inteira', async () => {
    seconds = null;
    expect(await chooseRecording(deps, 'p')).toMatchObject({ warning: expect.stringMatching(/Se o arquivo toca até o fim/) });
    await expect(importRecording(deps, 'p', START.toISOString())).resolves.toMatchObject({ warning: null });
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

  it.each([
    ['sumiu', 'ENOENT: no such file or directory'],
    ['está preso por outro programa', 'EBUSY: resource busy or locked'],
    ['o Windows não abre (código sem nome no Node)', 'UNKNOWN: unknown error'],
  ])('o arquivo que %s vira mensagem clara, sem o caminho dele', async (_name, reason) => {
    decode = () => Promise.reject(Object.assign(new Error(`${reason}, open 'C:\\fora\\entrevista.m4a'`), { code: reason.split(':')[0] }));
    const error = await run().then(() => null, (e: Error) => e);
    expect(error).toBeInstanceOf(Error);
    expect(error!.message).not.toMatch(/C:\\|ENOENT|EBUSY|UNKNOWN/);
  });

  it('o app morto enquanto grava a ficha não deixa uma pasta que ninguém vê', async () => {
    const dir = join(meetingsDir(), ID);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'importacao.part'), '');
    writeFileSync(join(dir, 'mic.wav'), new Uint8Array(1000));
    writeFileSync(join(dir, 'meta.yaml'), '');
    await recoverRecordings(deps);
    expect(folders()).toHaveLength((await listMeetings(deps, 'p')).length);
  });

  it('o arquivo preso já na escolha vira mensagem clara, sem o caminho dele', async () => {
    deps.audioDecoding.probe = () =>
      Promise.reject(Object.assign(new Error("EBUSY: resource busy or locked, open 'C:\\fora\\a.m4a'"), { code: 'EBUSY' }));
    await expect(chooseRecording(deps, 'p')).rejects.toThrow(/^Não consegui ler ou gravar o áudio/);
  });

  it.each([
    ['presa por outro programa', true],
    ['editada à mão e quebrada', false],
  ])('a marca não leva a reunião cuja ficha está %s', async (_name, locked) => {
    await run();
    const dir = join(meetingsDir(), ID);
    writeFileSync(join(dir, 'importacao.part'), '');
    if (locked) {
      files.readMeta = async () => null;
      files.readText = () => Promise.reject(Object.assign(new Error('EBUSY'), { code: 'EBUSY' }));
    } else {
      writeFileSync(join(dir, 'meta.yaml'), `${readFileSync(join(dir, 'meta.yaml'), 'utf8')}\n: [quebrada`);
    }
    await recoverRecordings(deps);
    expect(readdirSync(dir).sort()).toEqual(['importacao.part', 'meta.yaml', 'mic.wav']);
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

  it('o aviso do commit não mostra o texto cru do git', async () => {
    vi.spyOn(console, 'error').mockImplementationOnce(() => undefined);
    deps.git.commit = () => Promise.reject(new Error("fatal: bad object in 'C:/fora/.git'"));
    const warning = (await run())?.warning;
    expect(warning).toMatch(/Não importe de novo\. O git recusou o registro/);
    expect(warning).not.toMatch(/fatal|C:/);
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

  it.each([
    ['gravação', () => startRecording(deps, { projectId: 'p', mode: 'presencial', headphones: false, micLabel: '' })],
    ['transcrição importada', () => importTranscript(deps, 'p', START.toISOString())],
  ])('%s do mesmo minuto não divide a pasta, e cancelar não a apaga', async (_name, other) => {
    deps.benchmark = { get: () => null, set: () => undefined };
    deps.pendingImports.set('p', { model: 'importada', segments: [{ speaker: 'Ana', track: 'sistema', startMs: 0, endMs: 1000, text: 'oi', words: [] }], names: {} } as never);
    // As duas listam as pastas antes de qualquer uma criar a sua.
    const list = files.folders.bind(files);
    let listed = 0;
    let release!: () => void;
    const both = new Promise<void>((resolve) => (release = resolve));
    files.folders = async (dir) => {
      const taken = await list(dir);
      if (++listed === 2) release();
      if (listed <= 2) await both;
      return taken;
    };
    let created!: () => void;
    const otherCreated = new Promise<void>((resolve) => (created = resolve));
    decode = async (_path, onPcm, signal) => {
      await onPcm(SECOND);
      await otherCreated;
      void cancelRecordingImport(deps);
      signal.throwIfAborted();
      return { seconds: 1 };
    };
    await chooseRecording(deps, 'p');
    const importing = importRecording(deps, 'p', START.toISOString());
    await other();
    created();
    expect(await importing).toBeNull();
    for (const recording of deps.recordings.values()) for (const writer of Object.values(recording.writers)) await writer.close();

    expect(folders()).toHaveLength(1);
    expect(existsSync(join(meetingsDir(), folders()[0]!, 'meta.yaml'))).toBe(true);
  });

  it('uma sobra que não apaga não para a recuperação, e sai na próxima abertura', async () => {
    const stuck = join(meetingsDir(), ID);
    mkdirSync(stuck, { recursive: true });
    writeFileSync(join(stuck, 'importacao.part'), '');
    writeFileSync(join(stuck, 'mic.wav'), new Uint8Array(1000));
    const next = join(meetingsDir(), `${ID}-2`);
    await files.writeMeta(next, {
      id: `${ID}-2`, mode: 'presencial', headphones: false, micLabel: '', startedAt: START.toISOString(),
      endedAt: null, durationSec: 0, interrupted: false,
    });
    writeFileSync(join(next, 'mic.wav'), new Uint8Array(44 + 32_000));
    // O mic.wav preso por outro programa: nem ele nem a pasta saem, mas o resto dela pode sair.
    const { removeFile, removeFolder } = files;
    const busy = () => Promise.reject(Object.assign(new Error('EBUSY: resource busy'), { code: 'EBUSY' }));
    files.removeFile = (path) => (path === join(stuck, 'mic.wav') ? busy() : removeFile(path));
    files.removeFolder = async (dir) => {
      if (dir !== stuck) return removeFolder(dir);
      rmSync(join(stuck, 'importacao.part'), { force: true });
      return busy();
    };

    expect(await recoverRecordings(deps)).toEqual([`${ID}-2`]);
    expect((await listMeetings(deps, 'p')).map((m) => m.id)).toEqual([`${ID}-2`]);
    Object.assign(files, { removeFile, removeFolder });
    await recoverRecordings(deps);
    expect(folders()).toEqual([`${ID}-2`]);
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

  // A janela que decodifica demora e o disco também: o cancelamento pode cair em qualquer passo.
  it.each(['folders', 'createFolder', 'writeText', 'openTrack', 'freeBytes'] as const)('cancelar durante %s não deixa nada', async (step) => {
    const original = files[step].bind(files) as (...args: unknown[]) => Promise<unknown>;
    Object.assign(files, {
      [step]: async (...args: unknown[]) => {
        const value = await original(...args);
        void cancelRecordingImport(deps);
        return value;
      },
    });
    // Como o decodificador real: com o sinal já abortado, nem abre o arquivo.
    decode = async (_path, onPcm, signal) => {
      signal.throwIfAborted();
      await onPcm(SECOND);
      return { seconds: 1 };
    };
    expect(await run()).toBeNull();
    expect(folders()).toEqual([]);
    expect(commits).toEqual([]);
    expect(jobs).toEqual([]);
    expect(deps.recordingImport.current).toBeNull();
  });

  it('cancelar enquanto o áudio fecha não deixa nada', async () => {
    const openTrack = files.openTrack.bind(files);
    files.openTrack = async (path) => {
      const writer = await openTrack(path);
      const close = writer.close.bind(writer);
      writer.close = async () => {
        await close();
        void cancelRecordingImport(deps);
      };
      return writer;
    };
    expect(await run()).toBeNull();
    expect(folders()).toEqual([]);
  });

  it('cancelar depois da ficha gravada mantém a reunião inteira, com commit e fila', async () => {
    const writeMeta = files.writeMeta.bind(files);
    files.writeMeta = async (dir, meta) => {
      await writeMeta(dir, meta);
      void cancelRecordingImport(deps);
    };
    await expect(run()).resolves.toMatchObject({ warning: null, meetings: [{ id: ID }] });
    expect(readdirSync(join(meetingsDir(), ID)).sort()).toEqual(['meta.yaml', 'mic.wav']);
    expect(commits).toHaveLength(1);
    expect(jobs).toHaveLength(1);
  });
});
