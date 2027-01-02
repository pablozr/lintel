import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DraftLine, RecordingPrefs, WhisperBenchmark } from '../../../../shared/contracts';
import { FakeDiarizer } from '../adapters/fake-diarizer';
import { FakeLiveTranscriber } from '../adapters/fake-live-transcriber';
import { FakeTranscriber } from '../adapters/fake-transcriber';
import { FsMeetingFiles } from '../adapters/fs-meeting-files';
import { MemoryVoiceStore } from '../adapters/memory-voice-store';
import { NoEchoCanceller } from '../adapters/no-echo-canceller';
import type { TranscribeCheckpoint } from '../domain/transcript';
import { echoOf, pcm, speechLike } from '../domain/test-signals';
import { meetingKey } from '../domain/speakers';
import { headerDataBytes } from '../domain/wav';
import type { MeetingsDeps, TrackWriter, TranscribeContext, TranscribeInput, TranscriptJob } from '../ports';
import { appendAudioChunk } from './append-audio-chunk';
import { deleteExpiredAudio } from './delete-expired-audio';
import { correctLine } from './correct-line';
import { deleteMeetingAudio } from './delete-meeting-audio';
import { deleteVoice } from './delete-voice';
import { listExpiredAudio } from './list-expired-audio';
import { listMeetings } from './list-meetings';
import { listVoices } from './list-voices';
import { LIVE_BEHIND_MS } from './live-captions';
import { nameSpeakers } from './name-speakers';
import { readMeeting } from './read-meeting';
import { readMeetingAudio, type MeetingAudio } from './read-meeting-audio';
import { readMeetingWaveform } from './read-meeting-waveform';
import { readTranscript } from './read-transcript';
import { recoverRecordings } from './recover-recordings';
import { startRecording } from './start-recording';
import { stopRecording } from './stop-recording';
import { transcribeAgain } from './transcribe-again';
import { transcribeMeeting } from './transcribe-meeting';
import type { MachineInfo } from '../domain/machine';

/** Um segundo de áudio a 16 kHz, 16 bits. */
const SECOND = new Uint8Array(32_000).fill(1).buffer;

let root: string;
let deps: MeetingsDeps;
let commits: { paths: readonly string[]; message: string }[];
let prefs: RecordingPrefs;
let transcriber: FakeTranscriber;
let live: FakeLiveTranscriber;
/** A fila da transcrição na memória: o teste roda o job na mão com `transcribeMeeting`. */
let jobs: (TranscriptJob & { input: TranscribeInput })[];
let notices: string[];
let benchmark: WhisperBenchmark | null;
let denoise: boolean;
let echo: NoEchoCanceller;
let diarizer: FakeDiarizer;
let voices: MemoryVoiceStore;
let machine: MachineInfo;
let audioDays: number | null;
let vocabulary: string[];

/** O áudio servido, com os pedaços juntos. */
async function joined(audio: MeetingAudio): Promise<Uint8Array<ArrayBuffer>> {
  const pieces: Uint8Array[] = [];
  for await (const piece of audio.pieces) pieces.push(piece);
  return new Uint8Array(Buffer.concat(pieces));
}

/** A cópia das vozes tem teste próprio, em voice-backup.test.ts. */
const unused = () => Promise.reject(new Error('fora deste teste'));

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'lintel-meetings-'));
  commits = [];
  prefs = { mode: 'online', micId: null, headphones: false };
  transcriber = new FakeTranscriber();
  // Sem o motor ao vivo, vale a reserva. Os testes dele o ligam.
  live = new FakeLiveTranscriber({ missingBytes: 1 });
  echo = new NoEchoCanceller();
  diarizer = new FakeDiarizer();
  voices = new MemoryVoiceStore();
  jobs = [];
  notices = [];
  benchmark = { model: 'small', live: false, rtf: { small: 0.2 }, measuredAt: '2026-12-17T14:00:00.000Z' };
  denoise = false;
  audioDays = null;
  vocabulary = [];
  machine = { cpus: 8, cores: 8, memoryGb: 16, onBattery: false, gpus: [] };
  deps = {
    files: new FsMeetingFiles(),
    git: { commit: async (_dir, paths, message) => void commits.push({ paths, message }), retry: async () => false },
    projectDir: () => root,
    projectDirs: () => [root],
    audioDays: async () => audioDays,
    vocabulary: async () => vocabulary,
    prefs: { get: () => prefs, set: (next) => (prefs = next) },
    recordings: new Map(),
    clock: { now: () => new Date(2026, 11, 17, 14, 30) },
    transcriber,
    live,
    diarizer,
    voices,
    voiceVault: { seal: unused, open: unused },
    transcriptFile: { choose: async () => null },
    pendingImports: new Map(),
    recordingFile: { choose: async () => null },
    audioDecoding: { probe: async () => ({ seconds: null }), decode: async () => ({ seconds: null }) },
    pendingRecordings: new Map(),
    recordingImport: { current: null },
    voiceFile: { chooseTarget: unused, chooseSource: unused, write: unused, read: unused },
    echo,
    machine: async () => machine,
    transcripts: {
      enqueue: (input) =>
        void jobs.push({ id: `job-${jobs.length + 1}`, state: 'na-fila', progress: 0, error: null, checkpoint: null, input }),
      latest: (projectDir, meetingId) =>
        jobs.filter((j) => j.input.projectDir === projectDir && j.input.meetingId === meetingId).at(-1) ?? null,
      retry: (jobId) => {
        const job = jobs.find((j) => j.id === jobId);
        if (job?.state === 'falhou') Object.assign(job, { state: 'na-fila', error: null });
      },
    },
    benchmark: { get: () => benchmark, set: (next) => (benchmark = next) },
    modelDownload: { current: null },
    denoise: () => denoise,
    notify: (title, body) => void notices.push(`${title}: ${body}`),
  };
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

const start = (mode: 'online' | 'presencial' = 'online', headphones = true) =>
  startRecording(deps, { projectId: 'p', mode, headphones, micLabel: 'Microfone USB' });

const header = (path: string) => headerDataBytes(new Uint8Array(readFileSync(path).subarray(0, 44)));

describe('começo da gravação', () => {
  it('dois pedidos quase juntos abrem uma gravação só', async () => {
    const results = await Promise.allSettled([start(), start()]);
    expect(results.map((r) => r.status)).toEqual(['fulfilled', 'rejected']);
    expect(results[1]).toMatchObject({ reason: { message: expect.stringContaining('Já há uma gravação') } });
    expect(deps.recordings.size).toBe(1);
    expect(await listMeetings(deps, 'p')).toHaveLength(1);
  });

  it('um começo que falhou não impede o seguinte', async () => {
    vi.spyOn(deps.files, 'openTrack').mockRejectedValueOnce(new Error('disco cheio'));
    await expect(start()).rejects.toThrow('disco cheio');
    await expect(start()).resolves.toMatchObject({ mode: 'online' });
  });

  describe('que falha no meio', () => {
    const original = new Error('disco cheio');
    let closes: ReturnType<typeof vi.spyOn>[];

    /** Uma reunião do mesmo minuto, já com áudio: a limpeza não pode encostar nela. */
    async function recordedBefore() {
      const { id } = await start();
      await appendAudioChunk(deps, { meetingId: id, sampleIndex: 0, perfNow: 0, mic: SECOND, sistema: SECOND });
      await stopRecording(deps, { meetingId: id, notes: [] });
      jobs = [];
      return ['mic.wav', 'sistema.wav', 'meta.yaml'].map((name) => {
        const path = join(root, 'reunioes', id, name);
        return { path, bytes: readFileSync(path) };
      });
    }

    const failures: Record<string, () => void> = {
      'na 1ª trilha': () => failTrack(1),
      'na 2ª trilha': () => failTrack(2),
      'na ficha, já escrita': () => {
        const write = deps.files.writeMeta.bind(deps.files);
        vi.spyOn(deps.files, 'writeMeta').mockImplementationOnce(async (dir, meta) => {
          await write(dir, meta);
          throw original;
        });
      },
      'na reserva das legendas': () => {
        // Sem o motor ao vivo, o começo consulta o benchmark.
        deps.live = new FakeLiveTranscriber({ missingBytes: 1 });
        vi.spyOn(deps.benchmark, 'get').mockImplementationOnce(() => {
          throw original;
        });
      },
    };

    function failTrack(nth: number) {
      const open = deps.files.openTrack.bind(deps.files);
      let count = 0;
      vi.spyOn(deps.files, 'openTrack').mockImplementation(async (path) => {
        if (++count === nth) throw original;
        const writer = await open(path);
        closes.push(vi.spyOn(writer, 'close'));
        return writer;
      });
    }

    /** Conta os fechamentos quando a falha vem depois das trilhas. */
    const watchTracks = () => failTrack(0);

    beforeEach(() => {
      closes = [];
      vi.spyOn(console, 'error').mockImplementation(() => undefined);
    });
    afterEach(() => vi.restoreAllMocks());

    it.each([
      ['na 1ª trilha', 0],
      ['na 2ª trilha', 1],
      ['na ficha, já escrita', 2],
      ['na reserva das legendas', 2],
    ])('%s: devolve o erro original, fecha as trilhas, não deixa pasta e a próxima funciona', async (where, opened) => {
      const before = await recordedBefore();
      if (opened === 2) watchTracks();
      failures[where]!();
      await expect(start()).rejects.toBe(original);

      expect(closes).toHaveLength(opened);
      for (const close of closes) expect(close).toHaveBeenCalledOnce();
      expect(await deps.files.folders(join(root, 'reunioes'))).toEqual(['2026-12-17-1430']);
      expect(await listMeetings(deps, 'p')).toHaveLength(1);
      expect(await recoverRecordings(deps)).toEqual([]);
      for (const { path, bytes } of before) expect(readFileSync(path).equals(bytes)).toBe(true);

      const next = await start();
      expect(next.id).toBe('2026-12-17-1430-2');
      await appendAudioChunk(deps, { meetingId: next.id, sampleIndex: 0, perfNow: 0, mic: SECOND, sistema: SECOND });
      expect((await stopRecording(deps, { meetingId: next.id, notes: [] })).durationSec).toBe(1);
    });

    it.each(['close', 'removeFile', 'removeFolder'] as const)('se a limpeza falha em %s, o erro continua o original e nada vira reunião', async (step) => {
      const open = deps.files.openTrack.bind(deps.files);
      vi.spyOn(deps.files, 'openTrack').mockImplementation(async (path) => {
        const writer = await open(path);
        const close = writer.close.bind(writer);
        closes.push(
          vi.spyOn(writer, 'close').mockImplementation(async () => {
            await close();
            if (step === 'close') throw new Error('não fechou');
          }),
        );
        return writer;
      });
      if (step !== 'close') vi.spyOn(deps.files, step).mockRejectedValue(new Error('arquivo preso'));
      failures['na ficha, já escrita']!();
      await expect(start()).rejects.toBe(original);

      // Fechar uma falha e a outra é fechada mesmo assim.
      expect(closes).toHaveLength(2);
      for (const close of closes) expect(close).toHaveBeenCalledOnce();
      expect(await listMeetings(deps, 'p')).toEqual([]);
      expect(await recoverRecordings(deps)).toEqual([]);
      await expect(start()).resolves.toMatchObject({ mode: 'online' });
    });

    it('com a ficha e a pasta presas, a ficha fica vazia e não sobra uma reunião fantasma', async () => {
      for (const step of ['removeFile', 'removeFolder'] as const) vi.spyOn(deps.files, step).mockRejectedValue(new Error('arquivo preso'));
      failures['na ficha, já escrita']!();
      await expect(start()).rejects.toBe(original);
      expect(await listMeetings(deps, 'p')).toEqual([]);
      expect(await recoverRecordings(deps)).toEqual([]);
    });

    it('durante a limpeza, outro começo é recusado e a pasta que uma importação reservou fica', async () => {
      const other = join(root, 'reunioes', '2026-12-17-1430-2');
      const remove = deps.files.removeFolder.bind(deps.files);
      let during: Promise<unknown> | undefined;
      vi.spyOn(deps.files, 'removeFolder').mockImplementationOnce(async (dir) => {
        await deps.files.writeText(join(other, 'mic.wav'), 'áudio da importação');
        during = start().catch((error: Error) => error.message);
        await during;
        await remove(dir);
      });
      failTrack(2);
      await expect(start()).rejects.toBe(original);
      expect(await during).toContain('Já há uma gravação');
      expect(await deps.files.folders(join(root, 'reunioes'))).toEqual(['2026-12-17-1430-2']);
      expect(readFileSync(join(other, 'mic.wav'), 'utf8')).toBe('áudio da importação');
      expect(deps.recordings.size).toBe(0);
    });

    it('na criação da pasta, não apaga nada', async () => {
      const before = await recordedBefore();
      vi.spyOn(deps.files, 'createFolder').mockRejectedValueOnce(original);
      const removeFolder = vi.spyOn(deps.files, 'removeFolder');
      await expect(start()).rejects.toBe(original);
      expect(removeFolder).not.toHaveBeenCalled();
      for (const { path, bytes } of before) expect(readFileSync(path).equals(bytes)).toBe(true);
    });
  });
});

describe('ficha de uma reunião', () => {
  it('lê só a pasta escolhida, com o mesmo estado da lista, mesmo depois de apagar o áudio', async () => {
    const { id } = await start();
    await stopRecording(deps, { meetingId: id, notes: [] });
    const [expected] = await listMeetings(deps, 'p');
    const folders = vi.spyOn(deps.files, 'folders');
    const meta = vi.spyOn(deps.files, 'readMeta');
    const latest = vi.spyOn(deps.transcripts, 'latest');
    const meeting = await readMeeting(deps, 'p', id);
    expect(meeting).toEqual(expected);
    expect(meeting.audio).toEqual(['mic', 'sistema']);
    expect(folders).not.toHaveBeenCalled();
    expect(meta).toHaveBeenCalledExactlyOnceWith(join(root, 'reunioes', id));
    expect(latest).toHaveBeenCalledExactlyOnceWith(root, id);
    await deps.files.deleteAudio(join(root, 'reunioes', id));
    expect(await readMeeting(deps, 'p', id)).toEqual({ ...meeting, audio: [] });
  });

  it('recusa caminhos, ficha ausente, ilegível ou de outra reunião', async () => {
    const meta = vi.spyOn(deps.files, 'readMeta');
    for (const id of ['', '..', '../outra', '..\\outra', '.oculta'])
      await expect(readMeeting(deps, 'p', id)).rejects.toThrow('Reunião inválida');
    expect(meta).not.toHaveBeenCalled();
    const path = join(root, 'reunioes', 'm', 'meta.yaml');
    for (const text of [null, 'id: [', 'id: outra\nstartedAt: agora']) {
      if (text) await deps.files.writeText(path, text);
      await expect(readMeeting(deps, 'p', 'm')).rejects.toThrow('Reunião não encontrada: m');
    }
  });
});

describe('gravação', () => {
  it('adianta a consulta só quando a gravação começa com sucesso', async () => {
    const prewarm = vi.fn();
    deps.prewarmPhysicalCores = prewarm;
    const meeting = await start();
    expect(prewarm).toHaveBeenCalledOnce();
    await expect(start()).rejects.toThrow('Já há uma gravação');
    expect(prewarm).toHaveBeenCalledOnce();
    await stopRecording(deps, { meetingId: meeting.id, notes: [] });
  });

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
    Object.assign(jobs[0]!, { state: 'pronto' });
    const part = join(root, 'reunioes', meeting.id, 'mic-sem-eco.wav.part');
    writeFileSync(part, 'parcial');
    const [after] = await deleteMeetingAudio(deps, 'p', meeting.id);
    expect(existsSync(part)).toBe(false);
    expect(after?.audio).toEqual([]);
    expect(after?.durationSec).toBe(1);
    expect(existsSync(join(root, 'reunioes', meeting.id, 'notas.md'))).toBe(true);
    await expect(deleteMeetingAudio(deps, 'p', '../fora')).rejects.toThrow('inválida');
  });
});

describe('prazo do áudio', () => {
  /** Grava 1 s no dia pedido e, se for o caso, deixa a transcrição pronta no disco. */
  async function recordOn(day: number, transcribed = true) {
    deps.clock = { now: () => new Date(2026, 10, day, 10) };
    const { id } = await start();
    await appendAudioChunk(deps, { meetingId: id, sampleIndex: 0, perfNow: 0, mic: SECOND, sistema: SECOND });
    await stopRecording(deps, { meetingId: id, notes: [] });
    Object.assign(jobs.at(-1)!, { state: transcribed ? 'pronto' : 'falhou' });
    if (transcribed) writeFileSync(join(root, 'reunioes', id, 'transcricao.json'), JSON.stringify({
      segmentos: [{ inicioMs: 0, fimMs: 900, falante: 'voce', texto: 'Olá.' }],
    }));
    return id;
  }
  const ids = async () => (await listExpiredAudio(deps, 'p')).expired.map((m) => m.id);

  it('sem prazo, nunca lista; com prazo, só o que venceu e já foi transcrito', async () => {
    const old = await recordOn(1);
    await recordOn(2, false);
    const lost = await recordOn(3);
    rmSync(join(root, 'reunioes', lost, 'transcricao.json'));
    await recordOn(20);
    deps.clock = { now: () => new Date(2026, 11, 1, 10) };
    expect(await listExpiredAudio(deps, 'p')).toEqual({ days: null, expired: [] });
    audioDays = 30;
    expect(await ids()).toEqual([old]);
    deps.clock = { now: () => new Date(2026, 11, 1, 9, 59) };
    expect(await ids()).toEqual([]);
  });

  it('preserva o áudio se uma fala se corrompe depois da confirmação ou a ficha aponta para outra pasta', async () => {
    const old = await recordOn(1);
    const wrong = await recordOn(2);
    const recent = await recordOn(28);
    audioDays = 20;
    deps.clock = { now: () => new Date(2026, 10, 29, 10) };
    expect(await ids()).toEqual([wrong, old]);
    const dir = join(root, 'reunioes');
    const path = join(dir, old, 'transcricao.json');
    const data = JSON.parse(readFileSync(path, 'utf8'));
    data.segmentos.push({});
    writeFileSync(path, JSON.stringify(data));
    const meta = join(dir, wrong, 'meta.yaml');
    writeFileSync(meta, readFileSync(meta, 'utf8').replace(wrong, recent));
    expect(await ids()).toEqual([]);
    await deleteExpiredAudio(deps, 'p', [old, wrong, recent]);
    for (const id of [old, wrong, recent]) expect(existsSync(join(dir, id, 'mic.wav'))).toBe(true);
    await expect(deleteMeetingAudio(deps, 'p', wrong)).rejects.toThrow('não encontrada');
    await expect(transcribeAgain(deps, 'p', wrong)).rejects.toThrow('não encontrada');
    await expect(transcribeAgain(deps, 'p', '')).rejects.toThrow('inválida');
    await expect(transcribeMeeting(deps, jobs[1]!.input, jobContext())).rejects.toThrow('não encontrada');
  });

  it('apaga só o que foi confirmado e está vencido, e a transcrição fica', async () => {
    const first = await recordOn(1);
    const second = await recordOn(2);
    const recent = await recordOn(28);
    audioDays = 20;
    deps.clock = { now: () => new Date(2026, 10, 29, 10) };
    expect((await deleteExpiredAudio(deps, 'p', [first, recent, '../fora'])).expired.map((m) => m.id)).toEqual([second]);
    const audio = Object.fromEntries((await listMeetings(deps, 'p')).map((m) => [m.id, m.audio.length]));
    expect(audio).toEqual({ [first]: 0, [second]: 2, [recent]: 2 });
    expect(existsSync(join(root, 'reunioes', first, 'transcricao.json'))).toBe(true);
  });
});

describe('vazamento ao vivo', () => {
  /** Grava 32 s de chamada em pedaços de 1 s e devolve o aviso de cada pedaço. */
  async function recordCall(mic: Int16Array, system: Int16Array) {
    const meeting = await start();
    const acks: boolean[] = [];
    for (let i = 0; i < 32; i++) {
      const part = (pcm: Int16Array) => pcm.slice(i * 16_000, (i + 1) * 16_000).buffer;
      const ack = await appendAudioChunk(deps, { meetingId: meeting.id, sampleIndex: i * 16_000, perfNow: i * 1000, mic: part(mic), sistema: part(system) });
      acks.push(ack.leak);
    }
    await stopRecording(deps, { meetingId: meeting.id, notes: [] });
    return acks;
  }

  const system = speechLike(32, 1);
  const user = speechLike(32, 2);

  it('de fone, avisa quando o microfone capta a chamada, logo depois dos primeiros 30 s', async () => {
    const acks = await recordCall(pcm(user, echoOf(system, 120, 0.1)), pcm(system));
    expect(acks.indexOf(true)).toBe(30);
    expect(acks.at(-1)).toBe(true);
  });

  it('não avisa quando o fone isola a chamada', async () => {
    const acks = await recordCall(pcm(user), pcm(system));
    expect(acks).not.toContain(true);
  });
});

describe('rascunho ao vivo, na reserva do Whisper', () => {
  // Parar uma gravação baixa o motor ao vivo; aqui ele nunca chega.
  beforeEach(() => void vi.spyOn(live, 'prepare').mockResolvedValue());

  const system = speechLike(24, 1);
  const user = speechLike(24, 2);

  /** Grava 24 s em pedaços de 1 s e junta as falas do rascunho que chegam nas respostas. */
  async function recordLive(mode: 'online' | 'presencial', headphones: boolean) {
    const meeting = await start(mode, headphones);
    const mic = pcm(user);
    const sys = pcm(system);
    const lines: DraftLine[] = [];
    for (let i = 0; i < 24; i++) {
      const part = (pcm: Int16Array) => pcm.slice(i * 16_000, (i + 1) * 16_000).buffer;
      const sistema = mode === 'online' ? part(sys) : null;
      const ack = await appendAudioChunk(deps, { meetingId: meeting.id, sampleIndex: i * 16_000, perfNow: i * 1000, mic: part(mic), sistema });
      lines.push(...ack.draft);
    }
    await stopRecording(deps, { meetingId: meeting.id, notes: [] });
    return lines;
  }

  it('com o benchmark liberando, transcreve pedaços de 5 a 10 s, cortados na pausa, com o falante da trilha', async () => {
    benchmark = { ...benchmark!, live: true };
    const lines = await recordLive('online', true);
    expect(lines.length).toBeGreaterThan(4);
    expect(new Set(lines.map((l) => l.text))).toEqual(new Set(['mic.', 'sistema.']));
    expect(new Set(lines.map((l) => l.track))).toEqual(new Set(['mic', 'sistema']));
    // Os pedaços se seguem sem buraco, e cada um tem de 5 a 10 s.
    const pieces = transcriber.windows.filter((_, i) => i % 2 === 0);
    expect(pieces[0]?.startMs).toBe(0);
    for (const [i, piece] of pieces.entries()) {
      expect(piece.endMs - piece.startMs).toBeGreaterThanOrEqual(5_000);
      expect(piece.endMs - piece.startMs).toBeLessThanOrEqual(10_000);
      if (i > 0) expect(piece.startMs).toBe(pieces[i - 1]!.endMs);
    }
  });

  it('sem fone, e no presencial, só o microfone vai, sem falante', async () => {
    benchmark = { ...benchmark!, live: true };
    const lines = await recordLive('online', false);
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.every((l) => l.track === null && l.text === 'mic.')).toBe(true);
    deps.clock = { now: () => new Date(2026, 11, 17, 15, 0) };
    const room = await recordLive('presencial', false);
    expect(room.length).toBeGreaterThan(1);
    expect(room.every((l) => l.track === null && l.text === 'mic.')).toBe(true);
  });

  it('desligado quando o benchmark não liberou, e um erro do Whisper desliga sem parar a gravação', async () => {
    expect(await recordLive('online', true)).toEqual([]);
    expect(transcriber.windows).toEqual([]);

    benchmark = { ...benchmark!, live: true };
    deps.clock = { now: () => new Date(2026, 11, 17, 15, 0) };
    let calls = 0;
    transcriber.transcribe = async () => {
      calls++;
      throw new Error('sem o modelo small');
    };
    expect(await recordLive('online', true)).toEqual([]);
    expect(calls).toBe(1);
  });
});

/** A trilha do microfone recusa os pedaços até a função devolvida ser chamada. */
function refuseMic(id: string): () => void {
  const writer = deps.recordings.get(id)!.writers.mic as unknown as { handle: { write: unknown } };
  const write = writer.handle.write;
  writer.handle.write = async () => {
    throw new Error('EIO: mic');
  };
  return () => void (writer.handle.write = write);
}

describe('ao vivo depois de uma falha do disco', () => {
  const user = pcm(speechLike(60, 2));
  const send = (id: string, i: number) =>
    appendAudioChunk(deps, { meetingId: id, sampleIndex: i * 16_000, perfNow: i * 1000, mic: user.slice(i * 16_000, (i + 1) * 16_000).buffer, sistema: null });

  it('o motor ouve também o pedaço que o disco recusou: o horário das falas não atrasa', async () => {
    deps.live = live = new FakeLiveTranscriber();
    const { id } = await start('presencial', false);
    await send(id, 0);
    const back = refuseMic(id);
    for (let i = 1; i <= 5; i++) await expect(send(id, i)).rejects.toThrow('EIO');
    back();
    await send(id, 6);
    expect(live.samples.mic).toBe(7 * 16_000);
  });

  it('a reserva do Whisper anda com o arquivo: o trecho lido é o dos pedaços novos', async () => {
    vi.spyOn(live, 'prepare').mockResolvedValue();
    benchmark = { ...benchmark!, live: true };
    const { id } = await start('presencial', false);
    await send(id, 0);
    const back = refuseMic(id);
    for (let i = 1; i <= 40; i++) await send(id, i).catch(() => undefined);
    // O arquivo ainda não tem esse tempo: pedi-lo ao Whisper daria erro e desligaria o rascunho.
    expect(transcriber.windows).toEqual([]);
    back();
    for (let i = 41; i < 60; i++) await send(id, i);
    const { mic } = deps.recordings.get(id)!.writers;
    const draft = deps.recordings.get(id)!.live!;
    expect(mic!.dataBytes).toBe(60 * 32_000);
    expect(draft.startMs + draft.levels.length * 10).toBe(60_000);
    expect(transcriber.windows.at(-1)!.endMs).toBeGreaterThan(50_000);
  });
});

describe('texto ao vivo', () => {
  const system = speechLike(40, 1);
  const user = speechLike(40, 2);

  /** Grava em pedaços de 1 s. `mid` roda antes do pedaço pedido. Devolve as linhas como a tela as mostra no fim. */
  async function record(mode: 'online' | 'presencial', headphones: boolean, options: { seconds?: number; mic?: Int16Array; mid?: [second: number, run: () => void] } = {}) {
    const { seconds = 6, mic = pcm(user), mid } = options;
    const meeting = await start(mode, headphones);
    const sys = pcm(system);
    const screen = new Map<string, DraftLine>();
    for (let i = 0; i < seconds; i++) {
      if (mid?.[0] === i) mid[1]();
      const part = (audio: Int16Array) => audio.slice(i * 16_000, (i + 1) * 16_000).buffer;
      const sistema = mode === 'online' ? part(sys) : null;
      const ack = await appendAudioChunk(deps, { meetingId: meeting.id, sampleIndex: i * 16_000, perfNow: i * 1000, mic: part(mic), sistema });
      for (const line of ack.draft) screen.set(line.id, line);
    }
    return { meeting, lines: [...screen.values()].filter((l) => l.text || l.partial) };
  }

  beforeEach(() => void (deps.live = live = new FakeLiveTranscriber()));

  it('de fone, ouve as duas trilhas, cada uma com o seu falante, sem depender do benchmark', async () => {
    const { meeting, lines } = await record('online', true);
    expect(live.opened).toEqual([['mic', 'sistema']]);
    expect(live.samples).toEqual({ mic: 96_000, sistema: 96_000 });
    expect(lines.map((l) => l.track)).toEqual(['mic', 'sistema']);
    expect(lines[0]).toMatchObject({ at: 0, text: 'mic. mic. mic. mic. mic. mic.', partial: 'talvez' });
    await stopRecording(deps, { meetingId: meeting.id, notes: [] });
    expect(live.closed).toBe(true);
    expect(transcriber.windows).toEqual([]);
  });

  it('sem fone, e no presencial, só o microfone vai, sem falante', async () => {
    const { meeting, lines } = await record('online', false);
    await stopRecording(deps, { meetingId: meeting.id, notes: [] });
    expect(live.samples).toEqual({ mic: 96_000 });
    expect(lines.map((l) => l.track)).toEqual([null]);
    deps.clock = { now: () => new Date(2026, 11, 17, 15, 0) };
    await record('presencial', false);
    expect(live.opened).toEqual([['mic'], ['mic']]);
  });

  it('com a chamada vazando no microfone, a trilha da chamada para e o microfone segue sem falante', async () => {
    const { lines } = await record('online', true, { seconds: 40, mic: pcm(user, echoOf(system, 120, 0.1)) });
    // O vazamento aparece no pedaço 30, e já nele a chamada não vai mais.
    expect(live.samples).toEqual({ mic: 40 * 16_000, sistema: 30 * 16_000 });
    expect(lines.filter((l) => l.track === 'sistema').every((l) => !l.partial)).toBe(true);
    expect(lines.at(-1)).toMatchObject({ track: null, partial: 'talvez' });
  });

  it('o motor que cai ou se atrasa dá lugar à reserva, do ponto em que a gravação está', async () => {
    benchmark = { ...benchmark!, live: true };
    const down = await record('online', true, { seconds: 20, mid: [5, () => live.listener!.failed(new Error('saiu'))] });
    expect(live.closed).toBe(true);
    expect(live.samples.mic).toBe(5 * 16_000);
    expect(down.lines.every((l) => !l.partial)).toBe(true);
    expect(down.lines.some((l) => l.id.startsWith('whisper-'))).toBe(true);
    expect(transcriber.windows[0]!.startMs).toBeGreaterThanOrEqual(5_000);

    await stopRecording(deps, { meetingId: down.meeting.id, notes: [] });
    benchmark = { ...benchmark!, live: false };
    transcriber.windows.length = 0;
    deps.clock = { now: () => new Date(2026, 11, 17, 15, 0) };
    const slow = await record('online', true, { seconds: 8, mid: [3, () => (live.behind = LIVE_BEHIND_MS + 1)] });
    expect(live.closed).toBe(true);
    expect(transcriber.windows).toEqual([]);
    expect(slow.lines[0]!.text).toBe('mic. mic. mic.');
  });

  it('o motor que não abre não impede a gravação', async () => {
    live.open = () => {
      throw new Error('sem processo');
    };
    const { meeting, lines } = await record('online', true);
    expect(lines).toEqual([]);
    expect((await stopRecording(deps, { meetingId: meeting.id, notes: [] })).durationSec).toBeGreaterThanOrEqual(0);
  });

  it('sem o motor nesta máquina, parar uma gravação o baixa para a próxima, e a falha não aparece', async () => {
    deps.live = live = new FakeLiveTranscriber({ missingBytes: 1 });
    const { meeting } = await record('presencial', false, { seconds: 1 });
    expect(live.opened).toEqual([]);
    const prepare = vi.spyOn(live, 'prepare').mockRejectedValueOnce(new Error('sem rede'));
    await stopRecording(deps, { meetingId: meeting.id, notes: [] });
    deps.clock = { now: () => new Date(2026, 11, 17, 15, 0) };
    const second = await record('presencial', false, { seconds: 1 });
    await stopRecording(deps, { meetingId: second.meeting.id, notes: [] });
    expect(prepare).toHaveBeenCalledTimes(2);
    expect(await live.missing()).toBe(0);
  });
});

describe('parar que falha', () => {
  const full = new Error('ENOSPC: disco cheio');
  const folder = (id: string) => join(root, 'reunioes', id);
  const notes = [{ at: 1, text: 'prazo é março' }];
  const second = (meetingId: string, i: number) =>
    appendAudioChunk(deps, { meetingId, sampleIndex: i * 16_000, perfNow: i * 1000, mic: SECOND, sistema: SECOND });

  async function recording() {
    const { id } = await start();
    await second(id, 0);
    return { id, active: deps.recordings.get(id)! };
  }

  /** O arquivo fecha, mas o sistema avisa que a descarga no disco falhou. */
  function failClose(writer: TrackWriter) {
    const close = writer.close.bind(writer);
    return vi.spyOn(writer, 'close').mockImplementation(async () => {
      await close();
      throw full;
    });
  }

  beforeEach(() => void vi.spyOn(console, 'error').mockImplementation(() => undefined));
  afterEach(() => vi.restoreAllMocks());

  it.each(['mic', 'sistema'] as const)('ao fechar %s: fecha a outra trilha, guarda áudio e notas e transcreve como interrompida', async (track) => {
    const { id, active } = await recording();
    const other = vi.spyOn(active.writers[track === 'mic' ? 'sistema' : 'mic']!, 'close');
    const failed = failClose(active.writers[track]!);
    const stopping = stopRecording(deps, { meetingId: id, notes });
    await expect(stopping).rejects.toThrow('ENOSPC: disco cheio');
    await expect(stopping).rejects.toThrow('O áudio foi guardado');
    await expect(stopping).rejects.toMatchObject({ cause: full });

    // Fechar de novo depois de um erro não é seguro: uma vez só cada trilha.
    expect(failed).toHaveBeenCalledOnce();
    expect(other).toHaveBeenCalledOnce();
    for (const name of ['mic.wav', 'sistema.wav']) expect(header(join(folder(id), name))).toBe(32_000);
    expect(readFileSync(join(folder(id), 'notas.md'), 'utf8')).toContain('prazo é março');
    expect(await readMeeting(deps, 'p', id)).toMatchObject({ interrupted: true, durationSec: 1, endedAt: expect.any(String) });
    expect(jobs).toHaveLength(1);
    // A reunião não fica presa: outra gravação começa, e reabrir o app não mexe nela.
    await expect(start()).resolves.toMatchObject({ mode: 'online' });
    expect(await recoverRecordings(deps)).toEqual([]);
  });

  it('ao gravar a ficha: avisa que volta ao reabrir, e a recuperação traz áudio e notas', async () => {
    const { id } = await recording();
    vi.spyOn(deps.files, 'writeMeta').mockRejectedValueOnce(full);
    await expect(stopRecording(deps, { meetingId: id, notes })).rejects.toThrow(/ENOSPC: disco cheio.*reabrir/);
    expect(commits).toEqual([]);
    expect(jobs).toEqual([]);
    expect(deps.recordings.size).toBe(0);

    expect(await recoverRecordings(deps)).toEqual([id]);
    expect(await readMeeting(deps, 'p', id)).toMatchObject({ interrupted: true, durationSec: 1 });
    expect(readFileSync(join(folder(id), 'notas.md'), 'utf8')).toContain('prazo é março');
    expect(jobs).toHaveLength(1);
  });

  it.each(['writeCapture', 'writeText'] as const)('em %s: a reunião fecha inteira, entra na fila e o erro aparece', async (step) => {
    const { id } = await recording();
    vi.spyOn(deps.files, step).mockRejectedValueOnce(full);
    const lost = step === 'writeText' ? ' As notas não foram salvas.' : '';
    await expect(stopRecording(deps, { meetingId: id, notes })).rejects.toThrow(
      `A gravação parou com um erro: ENOSPC: disco cheio. O áudio foi guardado e a reunião está na lista.${lost}`,
    );
    expect(await readMeeting(deps, 'p', id)).toMatchObject({ interrupted: false, durationSec: 1, endedAt: expect.any(String) });
    expect(commits).toHaveLength(1);
    expect(jobs).toHaveLength(1);
  });

  it('no commit: a transcrição entra na fila mesmo assim, ao parar e ao recuperar', async () => {
    const { id } = await recording();
    const commit = vi.spyOn(deps.git, 'commit').mockRejectedValue(new Error('index.lock'));
    await expect(stopRecording(deps, { meetingId: id, notes })).rejects.toThrow('index.lock');
    expect(jobs).toHaveLength(1);

    const next = await recording();
    for (const writer of Object.values(next.active.writers)) await writer.close();
    deps.recordings.clear();
    await recoverRecordings(deps);
    expect(commit).toHaveBeenCalledTimes(2);
    expect(jobs.map((job) => job.input.meetingId)).toEqual([id, next.id]);
  });

  it('o git que não responde não segura a transcrição', async () => {
    const { id } = await recording();
    vi.spyOn(deps.git, 'commit').mockReturnValue(new Promise(() => undefined));
    void stopRecording(deps, { meetingId: id, notes });
    await vi.waitFor(() => expect(deps.git.commit).toHaveBeenCalled());
    expect(jobs.map((job) => job.input.meetingId)).toEqual([id]);
  });

  it('a ficha encerrada que deu erro depois de escrita ainda vai para a transcrição', async () => {
    const { id } = await recording();
    const write = deps.files.writeMeta.bind(deps.files);
    vi.spyOn(deps.files, 'writeMeta').mockImplementationOnce(async (dir, meta) => {
      await write(dir, meta);
      throw full;
    });
    // O commit que também falha não esconde a causa.
    vi.spyOn(deps.git, 'commit').mockRejectedValueOnce(new Error('index.lock'));
    await expect(stopRecording(deps, { meetingId: id, notes })).rejects.toThrow(/ENOSPC: disco cheio.*está na lista/);
    expect(jobs.map((job) => job.input.meetingId)).toEqual([id]);
    expect(deps.git.commit).toHaveBeenCalledOnce();
    expect(await recoverRecordings(deps)).toEqual([]);
  });

  it('a ficha encerrada que ficou cortada não é transcrita pela metade: volta inteira ao reabrir, com um job só', async () => {
    const { id } = await recording();
    const write = deps.files.writeMeta.bind(deps.files);
    vi.spyOn(deps.files, 'writeMeta').mockImplementationOnce(async (dir, meta) => {
      await write(dir, { ...meta, durationSec: 3600 });
      const file = join(dir, 'meta.yaml');
      const whole = readFileSync(file, 'utf8');
      writeFileSync(`${file}.x.lintel-tmp`, whole);
      writeFileSync(file, whole.slice(0, whole.indexOf('3600') + 2));
      throw full;
    });
    await expect(stopRecording(deps, { meetingId: id, notes })).rejects.toThrow('será recuperado quando você reabrir');
    expect(jobs).toEqual([]);
    expect(await recoverRecordings(deps)).toEqual([id]);
    expect(await deps.files.readMeta(folder(id))).toMatchObject({ durationSec: 3600, interrupted: false });
    expect(jobs.map((job) => job.input.meetingId)).toEqual([id]);
  });

  it('a fila que falha não impede o commit', async () => {
    const { id } = await recording();
    vi.spyOn(deps.transcripts, 'enqueue').mockImplementationOnce(() => {
      throw new Error('banco travado');
    });
    await expect(stopRecording(deps, { meetingId: id, notes })).rejects.toThrow('banco travado');
    expect(commits).toHaveLength(1);
  });

  it('só promete a recuperação se ela for achar a reunião', async () => {
    const { id } = await recording();
    vi.spyOn(deps.files, 'writeMeta').mockImplementationOnce(async (dir) => {
      // Mexida à mão durante a gravação: o app não escreve por cima.
      writeFileSync(join(dir, 'meta.yaml'), `id: ${id}\nstartedAt: 2026-12-17T14:30:00Z\nmode: [\n`);
      throw full;
    });
    const stopping = stopRecording(deps, { meetingId: id, notes });
    await expect(stopping).rejects.toThrow(`O áudio já gravado continua na pasta reunioes/${id}.`);
    await expect(stopping).rejects.not.toThrow('reabrir');
    expect(await recoverRecordings(deps)).toEqual([]);
  });

  it('a ficha que ficou vazia ao parar volta na próxima abertura, como o erro promete', async () => {
    const { id } = await recording();
    vi.spyOn(deps.files, 'writeMeta').mockImplementationOnce(async (dir) => {
      writeFileSync(join(dir, 'meta.yaml'), '');
      throw full;
    });
    await expect(stopRecording(deps, { meetingId: id, notes })).rejects.toThrow('será recuperado quando você reabrir');
    expect(await recoverRecordings(deps)).toEqual([id]);
  });

  it('parar duas vezes juntas é uma parada só, e até ela acabar outra gravação não começa', async () => {
    const { id } = await recording();
    const both = [stopRecording(deps, { meetingId: id, notes }), stopRecording(deps, { meetingId: id, notes: [] })];
    await expect(start()).rejects.toThrow('Já há uma gravação');
    const [first, again] = await Promise.all(both);
    expect(again).toEqual(first);
    expect(commits).toHaveLength(1);
    expect(jobs).toHaveLength(1);
    await expect(stopRecording(deps, { meetingId: id, notes })).rejects.toThrow('Nenhuma gravação em andamento');
  });

  it('o pedaço que já chegou entra nas duas trilhas; o que chega durante a parada é recusado', async () => {
    const { id } = await recording();
    const arrived = [second(id, 1), second(id, 2)];
    const stopping = stopRecording(deps, { meetingId: id, notes });
    await expect(second(id, 3)).rejects.toThrow('Nenhuma gravação em andamento');
    await Promise.all(arrived);
    expect((await stopping).durationSec).toBe(3);
    for (const name of ['mic.wav', 'sistema.wav']) expect(statSync(join(folder(id), name)).size).toBe(44 + 96_000);
    expect(JSON.parse(readFileSync(join(folder(id), 'captura.json'), 'utf8')).pedacos).toHaveLength(3);
  });

  it('um pedaço que falhou ao gravar não impede parar', async () => {
    const { id, active } = await recording();
    vi.spyOn(active.writers.sistema!, 'append').mockRejectedValueOnce(full);
    const failed = expect(second(id, 1)).rejects.toBe(full);
    expect((await stopRecording(deps, { meetingId: id, notes })).durationSec).toBe(2);
    await failed;
  });

  it('o app que fecha enquanto as trilhas fecham deixa notas e áudio para a recuperação', async () => {
    const { id, active } = await recording();
    vi.spyOn(active.writers.sistema!, 'close').mockReturnValue(new Promise(() => undefined));
    void stopRecording(deps, { meetingId: id, notes });
    await vi.waitFor(() => expect(active.writers.sistema!.close).toHaveBeenCalled());
    // O processo novo só tem o que ficou no disco.
    deps.recordings = new Map();
    expect(await recoverRecordings(deps)).toEqual([id]);
    expect(await readMeeting(deps, 'p', id)).toMatchObject({ interrupted: true, durationSec: 1 });
    expect(readFileSync(join(folder(id), 'notas.md'), 'utf8')).toContain('prazo é março');
  });

  it('o texto ao vivo que não fecha não impede guardar a gravação', async () => {
    const { id, active } = await recording();
    const close = vi.fn(() => {
      throw new Error('motor preso');
    });
    active.captions = { session: { push: vi.fn(), behindMs: () => 0, close }, lines: null!, separate: true, failed: false };
    expect((await stopRecording(deps, { meetingId: id, notes })).durationSec).toBe(1);
    expect(jobs).toHaveLength(1);
  });
});

describe('queda no meio da gravação', () => {
  const startedAt = '2026-12-17T14:30:00Z';
  const closed = `startedAt: ${startedAt}\nendedAt: ${startedAt}`;
  const open = closed.replace(`endedAt: ${startedAt}`, 'endedAt: null').padEnd(closed.length);

  /** A gravação que cai deixa as trilhas abertas no começo dela. */
  const leaveTrack = (id: string) => deps.files.writeText(join(root, 'reunioes', id, 'mic.wav'), '');

  it.each(['edição', 'substituição'])('revalida a ficha após %s com o mesmo tamanho e mtime', async (change) => {
    const id = '2026-12-17-1430';
    const dir = join(root, 'reunioes', id);
    const file = join(dir, 'meta.yaml');
    const time = new Date('2026-01-01');
    const endedAt = time.toISOString();
    await deps.files.writeMeta(dir, {
      id, mode: 'online', headphones: true, micLabel: 'Microfone USB',
      startedAt: endedAt, endedAt, durationSec: 0, interrupted: false,
    });
    await leaveTrack(id);
    utimesSync(file, time, time);
    expect(await deps.files.readMeta(dir, { skipFinished: true })).toBeNull();
    expect(await deps.files.readMeta(dir)).toMatchObject({ endedAt });
    expect(await recoverRecordings(deps)).toEqual([]);

    const yaml = readFileSync(file, 'utf8').replace(`endedAt: ${endedAt}`, 'endedAt: ' + 'null'.padEnd(endedAt.length));
    expect(Buffer.byteLength(yaml)).toBe(statSync(file).size);
    const target = change === 'edição' ? file : file + '.tmp';
    writeFileSync(target, yaml);
    utimesSync(target, time, time);
    if (target !== file) renameSync(target, file);
    expect(await recoverRecordings(deps)).toEqual([id]);
    expect(await recoverRecordings(deps)).toEqual([]);
    expect(jobs).toHaveLength(1);
  });

  it('não confunde endedAt no texto do microfone com o fim da gravação', async () => {
    const file = join(root, 'reunioes', 'a', 'meta.yaml');
    await deps.files.writeText(file, `id: a\nstartedAt: ${startedAt}\nmicLabel: |\n  endedAt: ${startedAt}\n`);
    await leaveTrack('a');
    expect(await recoverRecordings(deps)).toEqual(['a']);
  });

  it('não deixa uma ficha ausente ou inválida impedir o reparo das outras', async () => {
    const file = (id: string) => join(root, 'reunioes', id, 'meta.yaml');
    await deps.files.writeText(file('a'), 'id: a\n' + closed);
    await recoverRecordings(deps);
    rmSync(file('a'));
    await deps.files.writeText(file('b'), 'id: [');
    await deps.files.writeText(file('c'), 'id: c\nstartedAt: inválido');
    await deps.files.writeText(file('d'), 'id: d\n' + open);
    for (const id of ['a', 'b', 'd']) await leaveTrack(id);
    expect(await recoverRecordings(deps)).toEqual(['d']);
    writeFileSync(file('b'), 'id: b\n' + open);
    expect(await recoverRecordings(deps)).toEqual(['b']);
    writeFileSync(file('a'), 'id: a\n' + open);
    expect(await recoverRecordings(deps)).toEqual(['a']);
  });

  describe('com a ficha estragada', () => {
    const id = '2026-12-17-1430';
    const dir = () => join(root, 'reunioes', id);
    const metaFile = () => join(dir(), 'meta.yaml');
    const leave = (text: string | null, tracks: Record<string, number>) => {
      mkdirSync(dir(), { recursive: true });
      if (text !== null) writeFileSync(metaFile(), text);
      for (const [name, bytes] of Object.entries(tracks)) writeFileSync(join(dir(), name), new Uint8Array(44 + bytes));
    };
    const startedAtLocal = new Date(2026, 11, 17, 14, 30).toISOString();

    beforeEach(() => void vi.spyOn(console, 'error').mockImplementation(() => undefined));
    afterEach(() => vi.restoreAllMocks());

    it.each([
      ['vazia', ''],
      ['ausente', null],
      ['zerada pela queda de energia', '\0'.repeat(180)],
      ['cortada antes da data', `id: ${id}\nmode: online\nheadpho`],
      ['cortada no meio da data', `id: ${id}\nmode: online\nheadphones: false\nmicLabel: ''\nstartedAt: 2026-12-1`],
    ])('%s: refaz pelo nome da pasta e pelas trilhas', async (_, text) => {
      leave(text, { 'mic.wav': 64_000, 'sistema.wav': 64_000 });
      expect(await recoverRecordings(deps)).toEqual([id]);
      expect(await deps.files.readMeta(dir())).toMatchObject({
        id, mode: 'online', headphones: false, startedAt: startedAtLocal, durationSec: 2, interrupted: true,
      });
      expect(header(join(dir(), 'mic.wav'))).toBe(64_000);
      expect(jobs).toHaveLength(1);
      expect(await recoverRecordings(deps)).toEqual([]);
    });

    it('cortada no meio da data do fim: mantém o começo e não passa por encerrada', async () => {
      leave(`id: ${id}\nmode: online\nheadphones: true\nmicLabel: USB\nstartedAt: ${startedAt}\nendedAt: 2026-12-1`, { 'mic.wav': 32_000 });
      expect(await recoverRecordings(deps)).toEqual([id]);
      expect(await deps.files.readMeta(dir())).toMatchObject({ startedAt, headphones: true, durationSec: 1, interrupted: true });
    });

    const upToStart = `id: ${id}\nmode: online\nheadphones: true\nmicLabel: USB\nstartedAt: ${startedAt}\n`;
    const ended = `${upToStart}endedAt: 2026-12-17T14:30:02.000Z\ndurationSec: 32\ninterrupted: false\n`;
    it.each([
      ['logo depois da data do fim', 'endedAt: 2026-12-17T14:30:02.000Z'],
      ['depois da linha do fim', 'endedAt: 2026-12-17T14:30:02.000Z\n'],
      ['depois da linha da duração', 'endedAt: 2026-12-17T14:30:02.000Z\ndurationSec: 32\n'],
      ['depois do nome da duração', 'endedAt: 2026-12-17T14:30:02.000Z\ndurationSec:'],
      ['no meio da duração', 'endedAt: 2026-12-17T14:30:02.000Z\ndurationSec: 3'],
      ['no meio da última linha', 'endedAt: 2026-12-17T14:30:02.000Z\ndurationSec: 32\ninterrupted: fal'],
      ['no nome da última linha', 'endedAt: 2026-12-17T14:30:02.000Z\ndurationSec: 32\ninterr'],
    ])('cortada %s, com a cópia completa ao lado: não passa por encerrada', async (_, rest) => {
      leave(upToStart + rest, { 'mic.wav': 64_000 });
      writeFileSync(`${metaFile()}.x.lintel-tmp`, ended);
      expect(await deps.files.readMeta(dir())).toBeNull();
      expect(await recoverRecordings(deps)).toEqual([id]);
      expect(await deps.files.readMeta(dir())).toMatchObject({ startedAt, micLabel: 'USB', durationSec: 32, interrupted: false });
      expect(jobs).toHaveLength(1);
    });

    it.each([
      ['sem a quebra de linha no fim', 'endedAt: 2026-12-17T14:30:02.000Z\ndurationSec: 2\ninterrupted: false'],
      ['com as linhas em outra ordem', 'interrupted: false\ndurationSec: 2\nendedAt: 2026-12-17T14:30:02.000Z'],
      ['só com o fim', 'endedAt: 2026-12-17T14:30:02.000Z\n'],
      ['só com o fim, sem a quebra de linha', 'endedAt: 2026-12-17T14:30:02.000Z'],
      ['sem a última linha, com comentário e campo extra', 'endedAt: 2026-12-17T14:30:02.000Z\nsala: 3\ndurationSec: 3600 # conferi no Teams'],
      ['com uma linha solta no fim', 'endedAt: 2026-12-17T14:30:02.000Z\ndurationSec: 2\ninterrupted: false\nobs'],
    ])('editada à mão %s: fica como está', async (_, rest) => {
      leave(upToStart + rest, { 'mic.wav': 64_000 });
      expect(await recoverRecordings(deps)).toEqual([]);
      expect(jobs).toEqual([]);
    });

    it('editada à mão, fica como está mesmo com uma cópia velha que não saiu', async () => {
      const text = ended.replace('durationSec: 32', 'durationSec: 1 # conferi no Teams');
      leave(text, { 'mic.wav': 64_000 });
      writeFileSync(`${metaFile()}.x.lintel-tmp`, ended);
      expect(await recoverRecordings(deps)).toEqual([]);
      expect(readFileSync(metaFile(), 'utf8')).toBe(text);
      expect(await deps.files.readMeta(dir())).toMatchObject({ durationSec: 1 });
    });

    it('o git que não responde não segura a abertura do app', async () => {
      leave('', { 'mic.wav': 32_000 });
      const other = join(root, 'reunioes', '2026-12-17-1500');
      mkdirSync(other);
      writeFileSync(join(other, 'mic.wav'), new Uint8Array(32_044));
      vi.spyOn(deps.git, 'commit').mockReturnValue(new Promise(() => undefined));
      expect(await recoverRecordings(deps)).toEqual([id, '2026-12-17-1500']);
      expect(jobs).toHaveLength(2);
      expect(deps.git.commit).toHaveBeenCalledTimes(2);
    });

    it('só com o microfone, volta como presencial; o que se lê da ficha é mantido', async () => {
      leave('', { 'mic.wav': 32_000 });
      await recoverRecordings(deps);
      expect(await deps.files.readMeta(dir())).toMatchObject({ mode: 'presencial', headphones: false });
      writeFileSync(metaFile(), `id: ${id}\nmode: hibrida\nheadphones: true\nmicLabel: USB\nstar`);
      await recoverRecordings(deps);
      expect(await deps.files.readMeta(dir())).toMatchObject({ mode: 'hibrida', headphones: true, micLabel: 'USB' });
    });

    it('usa a cópia completa que ficou ao lado, já encerrada', async () => {
      const ended = { id, mode: 'online' as const, headphones: true, micLabel: 'USB', startedAt, endedAt: '2026-12-17T14:30:09Z', durationSec: 9, interrupted: false };
      await deps.files.writeMeta(dir(), ended);
      renameSync(metaFile(), `${metaFile()}.x.lintel-tmp`);
      leave('', { 'mic.wav': 32_000, 'sistema.wav': 32_000 });
      expect(await recoverRecordings(deps)).toEqual([id]);
      expect(await deps.files.readMeta(dir())).toEqual(ended);
      expect(commits.at(-1)?.message).toBe(`reunioes: grava ${id}`);
      expect(jobs).toHaveLength(1);
      expect(existsSync(`${metaFile()}.x.lintel-tmp`)).toBe(false);
    });

    it.each([
      ['só com o cabeçalho, é um começo desfeito', '', { 'mic.wav': 0, 'sistema.wav': 0 }],
      ['sem áudio, veio pelo git', '', {}],
      ['de outra reunião, é uma cópia', 'id: 2026-01-01-0900\nmode: online\n', { 'mic.wav': 32_000 }],
      ['mexida à mão, não é sobrescrita', `id: ${id}\nstartedAt: ${startedAt}\nmode: [\n`, { 'mic.wav': 32_000 }],
      ['com data inválida, não é sobrescrita', `id: ${id}\nstartedAt: ontem\n`, { 'mic.wav': 32_000 }],
    ])('%s: fica como está', async (_, text, tracks) => {
      leave(text, tracks);
      expect(await recoverRecordings(deps)).toEqual([]);
      expect(readFileSync(metaFile(), 'utf8')).toBe(text);
      expect(jobs).toEqual([]);
    });

    it('já transcrita, não é refeita: transcrever de novo passaria por cima do texto', async () => {
      leave('', { 'mic.wav': 32_000 });
      writeFileSync(join(dir(), 'transcricao.json'), '{}');
      expect(await recoverRecordings(deps)).toEqual([]);
      expect(console.error).toHaveBeenCalled();
    });

    it.each([
      ['com o áudio', { 'mic.wav': 64_000 }],
      ['sem o áudio, já apagado', {}],
    ])('já transcrita e cortada, %s: volta pela cópia, sem outro job', async (_, tracks: Record<string, number>) => {
      leave(ended.slice(0, ended.indexOf('32\n') + 1), tracks);
      writeFileSync(`${metaFile()}.x.lintel-tmp`, ended);
      writeFileSync(join(dir(), 'transcricao.json'), '{}');
      expect(await recoverRecordings(deps)).toEqual([id]);
      expect(readFileSync(metaFile(), 'utf8')).toBe(ended);
      expect(readFileSync(join(dir(), 'transcricao.json'), 'utf8')).toBe('{}');
      expect(jobs).toEqual([]);
      expect(commits.map((commit) => commit.message)).toEqual([`reunioes: grava ${id}`]);
    });

    it('fora do nome do app, não há data de onde refazer', async () => {
      const other = join(root, 'reunioes', 'ata-de-maio');
      mkdirSync(other, { recursive: true });
      writeFileSync(join(other, 'mic.wav'), new Uint8Array(32_044));
      expect(await recoverRecordings(deps)).toEqual([]);
      expect(existsSync(join(other, 'meta.yaml'))).toBe(false);
    });
  });

  it('ao reabrir, acerta o cabeçalho pelo tamanho e fecha a ficha como interrompida', async () => {
    const meeting = await start();
    expect(await recoverRecordings(deps)).toEqual([]);
    await appendAudioChunk(deps, { meetingId: meeting.id, sampleIndex: 0, perfNow: 0, mic: SECOND, sistema: SECOND });
    const mic = join(root, 'reunioes', meeting.id, 'mic.wav');
    // O app caiu depois de escrever mais meio segundo e antes de atualizar o cabeçalho.
    writeFileSync(mic, new Uint8Array(16_001), { flag: 'a' });
    // O processo morto fecha os arquivos sem acertar o cabeçalho.
    for (const recording of deps.recordings.values())
      for (const writer of Object.values(recording.writers)) await writer.close();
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

/** Um contexto de job na memória, como o da fila: guarda o checkpoint e aborta quando pedido. */
function jobContext(checkpoint: TranscribeCheckpoint | null = null) {
  const controller = new AbortController();
  const saves: { checkpoint: TranscribeCheckpoint; progress: number }[] = [];
  const ctx: TranscribeContext & { saves: typeof saves; controller: AbortController } = {
    get checkpoint() {
      return saves.at(-1)?.checkpoint ?? checkpoint;
    },
    save: (next, progress) => void saves.push({ checkpoint: next, progress }),
    signal: controller.signal,
    saves,
    controller,
  };
  return ctx;
}

async function recordOnline(seconds = 3, headphones = true) {
  const meeting = await start('online', headphones);
  for (let i = 0; i < seconds; i++)
    await appendAudioChunk(deps, { meetingId: meeting.id, sampleIndex: i * 16_000, perfNow: i * 1000, mic: SECOND, sistema: SECOND });
  await stopRecording(deps, { meetingId: meeting.id, notes: [] });
  return meeting.id;
}

describe('passada final', () => {
  it('planeja a fala durante o download e espera os modelos antes de transcrever', async () => {
    await recordOnline();
    const events: string[] = [];
    let release!: () => void;
    const downloading = new Promise<void>((resolve) => { release = resolve; });
    deps.transcriber.prepareVad = async () => { events.push('silero'); };
    transcriber.prepare = async () => {
      events.push('download');
      await downloading;
      events.push('pronto');
    };
    transcriber.speech = async () => {
      events.push('fala');
      release();
      return [{ startMs: 0, endMs: 1000 }];
    };
    transcriber.transcribe = async () => {
      events.push('palavras');
      return [];
    };
    await transcribeMeeting(deps, jobs[0]!.input, jobContext());
    expect(events).toEqual(['silero', 'download', 'fala', 'fala', 'pronto', 'palavras', 'palavras']);
  });

  it('falha no download cancela o VAD sem salvar janelas incompletas', async () => {
    await recordOnline();
    deps.transcriber.prepareVad = async () => {};
    transcriber.prepare = async () => { throw new Error('download interrompido'); };
    let cancelled = false;
    deps.transcriber.speech = (_path, signal) => new Promise((_, reject) => {
      signal.addEventListener('abort', () => {
        cancelled = true;
        reject(new Error('cancelado'));
      }, { once: true });
    });
    const ctx = jobContext();
    await expect(transcribeMeeting(deps, jobs[0]!.input, ctx)).rejects.toThrow('download interrompido');
    expect(cancelled).toBe(true);
    expect(ctx.saves.every((save) => !save.checkpoint.windows)).toBe(true);
    expect(transcriber.windows).toHaveLength(0);
  });

  it('parar a gravação põe a transcrição na fila, e o job grava json, markdown e commit', async () => {
    const id = await recordOnline();
    expect(jobs).toHaveLength(1);
    expect(jobs[0]?.input).toEqual({ projectDir: root, meetingId: id });
    expect((await listMeetings(deps, 'p'))[0]?.transcript).toEqual({ state: 'na-fila', progress: 0, error: null });

    const ctx = jobContext();
    await transcribeMeeting(deps, jobs[0]!.input, ctx);
    const dir = join(root, 'reunioes', id);
    const json = JSON.parse(readFileSync(join(dir, 'transcricao.json'), 'utf8'));
    expect(json.segmentos.map((s: { falante: string; texto: string }) => `${s.falante}: ${s.texto}`)).toEqual([
      'voce: mic.',
      // Na reunião online a chamada passa pela separação de falantes (ADR-0010).
      'sistema:0: sistema.',
    ]);
    expect(readFileSync(join(dir, 'transcricao.md'), 'utf8')).toContain('**Você** `00:00`');
    expect(commits.at(-1)?.message).toBe(`reunioes: transcreve ${id}`);
    expect(notices).toEqual([`Transcrição pronta: A reunião ${id} tem 2 falas.`]);
    expect(ctx.saves.at(-1)?.progress).toBe(1);

    Object.assign(jobs[0]!, { state: 'pronto' });
    expect((await listMeetings(deps, 'p'))[0]?.transcript?.state).toBe('pronta');
  });

  it('sem fone, tira o eco do microfone e transcreve a trilha limpa', async () => {
    const id = await recordOnline(3, false);
    const ctx = jobContext();
    await transcribeMeeting(deps, jobs[0]!.input, ctx);
    const dir = join(root, 'reunioes', id);
    expect(echo.calls).toEqual([
      { micPath: join(dir, 'mic.wav'), systemPath: join(dir, 'sistema.wav'), outPath: join(dir, 'mic-sem-eco.wav'), shiftMs: 0 },
    ]);
    expect(ctx.saves.some((s) => s.checkpoint.stage === 'eco')).toBe(true);
    const json = JSON.parse(readFileSync(join(dir, 'transcricao.json'), 'utf8'));
    expect(json.segmentos.map((s: { texto: string }) => s.texto)).toEqual(['mic-sem-eco.', 'sistema.']);
    // O microfone limpo é derivado: a ficha segue mostrando as duas trilhas gravadas.
    expect((await listMeetings(deps, 'p'))[0]?.audio).toEqual(['mic', 'sistema']);
  });

  it('a falha no VAD cancela o eco pendente e preserva o erro original', async () => {
    await recordOnline(3, false);
    let cancelled = false;
    deps.echo = {
      cancel: (_input, _progress, signal) => new Promise<void>((_, reject) => {
        signal.addEventListener('abort', () => {
          cancelled = true;
          reject(new Error('Eco cancelado'));
        }, { once: true });
      }),
    };
    transcriber.speech = async () => { throw new Error('Falha no VAD'); };
    await expect(transcribeMeeting(deps, jobs[0]!.input, jobContext())).rejects.toThrow('Falha no VAD');
    expect(cancelled).toBe(true);
  });

  it('a chamada vai para o Whisper enquanto o eco sai do microfone', async () => {
    const id = await recordOnline(3, false);
    const events: string[] = [];
    deps.echo = {
      cancel: async (input, onProgress) => {
        events.push('eco:começo');
        await new Promise((resolve) => setTimeout(resolve, 5));
        await echo.cancel(input, onProgress);
        events.push('eco:fim');
      },
    };
    const transcribe = transcriber.transcribe.bind(transcriber);
    transcriber.transcribe = async (path, ...rest) => {
      events.push(`whisper:${basename(path)}`);
      return transcribe(path, ...rest);
    };
    const ctx = jobContext();
    await transcribeMeeting(deps, jobs[0]!.input, ctx);
    expect(events).toEqual(['eco:começo', 'whisper:sistema.wav', 'eco:fim', 'whisper:mic-sem-eco.wav']);
    // As janelas do microfone entram no fim do plano, e a transcrição sai na mesma ordem de sempre.
    const last = ctx.saves.at(-1)!.checkpoint;
    expect(last.windows?.map((w) => w.track)).toEqual(['sistema', 'mic']);
    expect(last.micPending).toBe(false);
    const json = JSON.parse(readFileSync(join(root, 'reunioes', id, 'transcricao.json'), 'utf8'));
    expect(json.segmentos.map((s: { texto: string }) => s.texto)).toEqual(['mic-sem-eco.', 'sistema.']);
  });

  it('se cai com o eco no meio, a retomada refaz o eco e não repete a chamada', async () => {
    const id = await recordOnline(3, false);
    const input = jobs[0]!.input;
    const first = jobContext();
    deps.echo = {
      cancel: async (_input, _onProgress, signal) => {
        await new Promise((resolve) => setTimeout(resolve, 5));
        first.controller.abort(new Error('descartar'));
        signal.throwIfAborted();
      },
    };
    await expect(transcribeMeeting(deps, input, first)).rejects.toThrow('descartar');
    const saved = first.saves.at(-1)!.checkpoint;
    expect(saved.micPending).toBe(true);
    expect(saved.windows?.map((w) => w.track)).toEqual(['sistema']);
    expect(saved.words).toHaveLength(1);

    deps.echo = echo;
    transcriber.windows.length = 0;
    await transcribeMeeting(deps, input, jobContext(saved));
    expect(echo.calls).toHaveLength(1);
    expect(transcriber.windows).toHaveLength(1);
    expect(diarizer.calls).toHaveLength(1);
    const json = JSON.parse(readFileSync(join(root, 'reunioes', id, 'transcricao.json'), 'utf8'));
    expect(json.segmentos.map((s: { texto: string }) => s.texto)).toEqual(['mic-sem-eco.', 'sistema.']);
  });

  it('de fone sem vazamento, e no presencial, o microfone vai como está', async () => {
    await recordOnline();
    await transcribeMeeting(deps, jobs[0]!.input, jobContext());
    deps.clock = { now: () => new Date(2026, 11, 17, 15, 0) };
    const meeting = await start('presencial', false);
    await appendAudioChunk(deps, { meetingId: meeting.id, sampleIndex: 0, perfNow: 0, mic: SECOND, sistema: null });
    await stopRecording(deps, { meetingId: meeting.id, notes: [] });
    await transcribeMeeting(deps, jobs[1]!.input, jobContext());
    expect(echo.calls).toEqual([]);
  });

  it('no presencial lê só as amostras pedidas, mesmo em limites de byte ímpares', async () => {
    const { id } = await start('presencial', false);
    await appendAudioChunk(deps, { meetingId: id, sampleIndex: 0, perfNow: 0, mic: SECOND, sistema: null });
    await stopRecording(deps, { meetingId: id, notes: [] });
    const reads = vi.spyOn(deps.files, 'readSamples');
    const header = await joined(await readMeetingAudio(deps, 'p', id, 'bytes=0-43'));
    expect(headerDataBytes(header)).toBe(32_000);
    expect(reads).not.toHaveBeenCalled();
    const part = await joined(await readMeetingAudio(deps, 'p', id, 'bytes=47-50'));
    expect([...part]).toEqual([...new Uint8Array(SECOND, 3, 4)]);
    expect(reads).toHaveBeenCalledWith(expect.any(String), 3, 1);
    reads.mockRestore();
  });

  it('a tela lê as falas e ouve as trilhas misturadas, aos pedaços', async () => {
    const id = await recordOnline(3, false);
    expect(await readTranscript(deps, 'p', id)).toEqual({ lines: [], notes: [], speakers: [] });
    await transcribeMeeting(deps, jobs[0]!.input, jobContext());
    expect((await readTranscript(deps, 'p', id)).lines.map((l) => `${l.speaker} ${l.start}: ${l.text}`)).toEqual([
      'voce 0: mic-sem-eco.',
      'sistema:0 0: sistema.',
    ]);

    // Cada trilha tem 257 em toda amostra (bytes 0x01): a mistura dá 514.
    const whole = await readMeetingAudio(deps, 'p', id, null);
    expect(whole.total).toBe(44 + 96_000);
    const bytes = await joined(whole);
    expect(bytes.byteLength).toBe(whole.total);
    expect(headerDataBytes(bytes.subarray(0, 44))).toBe(96_000);
    const part = await readMeetingAudio(deps, 'p', id, 'bytes=64001-64004');
    expect(part.range).toEqual({ start: 64_001, end: 64_004 });
    expect([...(await joined(part))]).toEqual([0x02, 0x02, 0x02, 0x02]);
    expect((await readMeetingAudio(deps, 'p', id, 'bytes=96044-')).range).toBeNull();
    await expect(readMeetingAudio(deps, 'p', '../fora', null)).rejects.toThrow('Reunião inválida');
    expect(await readMeetingWaveform(deps, 'p', id)).toHaveLength(120);
  });

  it('o ducking de um pedaço sai igual ao do arquivo inteiro, e a onda segue as falas', async () => {
    // Você fala nos 2 primeiros segundos, a chamada nos 2 últimos.
    const mic = pcm(speechLike(4, 2).map((v, i) => (i < 32_000 ? v : 0)));
    const sys = pcm(speechLike(4, 1, 2));
    const meeting = await start();
    for (let i = 0; i < 4; i++) {
      const part = (p: Int16Array) => p.slice(i * 16_000, (i + 1) * 16_000).buffer;
      await appendAudioChunk(deps, { meetingId: meeting.id, sampleIndex: i * 16_000, perfNow: i * 1000, mic: part(mic), sistema: part(sys) });
    }
    await stopRecording(deps, { meetingId: meeting.id, notes: [] });
    const whole = await joined(await readMeetingAudio(deps, 'p', meeting.id, null));
    for (const [start, end] of [[44 + 61_111, 44 + 81_234], [44 + 1, 44 + 999], [100_000, 128_043]] as const) {
      const part = await readMeetingAudio(deps, 'p', meeting.id, `bytes=${start}-${end}`);
      expect(Buffer.from(await joined(part)).equals(Buffer.from(whole.subarray(start, end + 1)))).toBe(true);
    }
    // Só a chamada fala no fim: o chiado do microfone abaixa e a mistura fica quase igual à chamada.
    const mixed = new Int16Array(whole.slice(44).buffer);
    let diff = 0;
    for (let i = 56_000; i < 64_000; i++) diff = Math.max(diff, Math.abs(mixed[i]! - sys[i]!));
    expect(diff).toBeLessThan(20);
    const bars = await readMeetingWaveform(deps, 'p', meeting.id);
    expect(Math.max(...bars.slice(0, 60))).toBeGreaterThan(0.5);
    expect(Math.max(...bars.slice(60))).toBeGreaterThan(0.5);
  });

  it('retoma da primeira janela que falta, sem repetir as prontas', async () => {
    const id = await recordOnline();
    transcriber = new FakeTranscriber({ speech: () => [{ startMs: 0, endMs: 1_000 }, { startMs: 2_000, endMs: 2_900 }] });
    deps.transcriber = transcriber;
    const input = jobs[0]!.input;

    // Primeira tentativa: o VAD planeja e a primeira janela termina antes da queda.
    const first = jobContext();
    let calls = 0;
    const original = transcriber.transcribe.bind(transcriber);
    transcriber.transcribe = async (...args) => {
      if (++calls === 2) first.controller.abort('descartar');
      return original(...args);
    };
    await expect(transcribeMeeting(deps, input, first)).rejects.toThrow();
    const saved = first.saves.at(-1)!.checkpoint;
    expect(saved.windows).toHaveLength(2);
    expect(saved.words).toHaveLength(1);

    // Reabriu: segue da segunda janela.
    transcriber.transcribe = original;
    transcriber.windows.length = 0;
    await transcribeMeeting(deps, input, jobContext(saved));
    expect(transcriber.windows).toHaveLength(1);
    const json = JSON.parse(readFileSync(join(root, 'reunioes', id, 'transcricao.json'), 'utf8'));
    expect(json.segmentos).toHaveLength(2);
  });

  it.each([true, false])('na máquina fraca, só separa os falantes após confirmar a saída do processo (saída = %s)', async (exited) => {
    machine = { ...machine, cores: 4, cpus: 4 };
    await recordOnline();
    const events: string[] = [];
    deps.transcriber.openSession = (options, signal) => {
      expect(options.threads).toBe(3);
      events.push('abriu');
      return {
        transcribe: (path, window, speech) => {
          events.push('janela');
          return transcriber.transcribe(path, window, { ...options, speech }, signal);
        },
        close: async () => {
          await new Promise((resolve) => setTimeout(resolve, 1));
          if (!exited) throw new Error('saída não confirmada');
          events.push('fechou');
        },
      };
    };
    const diarize = diarizer.diarize.bind(diarizer);
    diarizer.diarize = async (...args) => {
      events.push('falantes');
      return diarize(...args);
    };
    const ctx = jobContext();
    const run = transcribeMeeting(deps, jobs[0]!.input, ctx);
    if (!exited) {
      await expect(run).rejects.toThrow('saída não confirmada');
      expect(events).toEqual(['abriu', 'janela', 'janela']);
      expect(ctx.saves.at(-1)!.checkpoint.words).toHaveLength(2);
      return;
    }
    await run;
    expect(events).toEqual(['abriu', 'janela', 'janela', 'fechou', 'falantes']);
  });

  it('a separação de falantes corre junto com o Whisper', async () => {
    await recordOnline();
    const events: string[] = [];
    const diarize = diarizer.diarize.bind(diarizer);
    diarizer.diarize = async (...args) => {
      events.push('falantes:começo');
      await new Promise((resolve) => setTimeout(resolve, 5));
      events.push('falantes:fim');
      return diarize(...args);
    };
    const transcribe = transcriber.transcribe.bind(transcriber);
    transcriber.transcribe = async (...args) => {
      events.push('whisper');
      return transcribe(...args);
    };
    const ctx = jobContext();
    await transcribeMeeting(deps, jobs[0]!.input, ctx);
    expect(events).toEqual(['falantes:começo', 'whisper', 'whisper', 'falantes:fim']);
    // O Whisper acabou antes: a última parte da barra é só a separação de falantes.
    expect(ctx.saves.some((s) => s.checkpoint.stage === 'falantes')).toBe(true);
    expect(ctx.saves.at(-1)?.checkpoint.speakers?.sistema).toHaveLength(1);
  });

  it('se a separação de falantes cai, o Whisper para e a retomada guarda as janelas prontas', async () => {
    await recordOnline();
    const input = jobs[0]!.input;
    const diarize = diarizer.diarize.bind(diarizer);
    diarizer.diarize = async () => {
      throw new Error('A separação de falantes falhou: addon caiu');
    };
    const first = jobContext();
    await expect(transcribeMeeting(deps, input, first)).rejects.toThrow('addon caiu');
    expect(transcriber.windows).toHaveLength(1);
    const saved = first.saves.at(-1)!.checkpoint;
    expect(saved.words).toHaveLength(1);

    diarizer.diarize = diarize;
    transcriber.windows.length = 0;
    await transcribeMeeting(deps, input, jobContext(saved));
    expect(transcriber.windows).toHaveLength(1);
    expect(diarizer.calls).toHaveLength(1);
  });

  it('mostra o download do modelo e "transcrever" volta a fila depois de uma falha', async () => {
    const id = await recordOnline();
    deps.transcriber = new FakeTranscriber({ downloadSteps: 4 });
    const ctx = jobContext();
    await transcribeMeeting(deps, jobs[0]!.input, ctx);
    expect(ctx.saves.filter((s) => s.checkpoint.stage === 'modelo').map((s) => s.progress)).toEqual([0.25, 0.5, 0.75, 1]);

    Object.assign(jobs[0]!, { state: 'falhou', error: 'whisper-cli saiu com o código 1' });
    expect((await listMeetings(deps, 'p'))[0]?.transcript).toMatchObject({ state: 'falhou', error: 'whisper-cli saiu com o código 1' });
    await expect(deleteMeetingAudio(deps, 'p', id)).resolves.toBeDefined();
    await expect(transcribeAgain(deps, 'p', id)).rejects.toThrow('apagado');
  });

  it('transcreve com o Parakeet, e a primeira transcrição da máquina mede só o small para o ao vivo', async () => {
    benchmark = null;
    const id = await recordOnline(40);
    transcriber = new FakeTranscriber({ speech: () => [{ startMs: 1_000, endMs: 39_000 }], rtf: { small: 0.1 } });
    deps.transcriber = transcriber;
    const ctx = jobContext();
    await transcribeMeeting(deps, jobs[0]!.input, ctx);
    expect(transcriber.measured).toEqual(['small']);
    expect(transcriber.prepared).toEqual(['parakeet', 'small']);
    expect(benchmark).toMatchObject({ model: 'parakeet', live: true, rtf: { small: 0.1 } });
    expect(ctx.saves.some((s) => s.checkpoint.stage === 'medindo')).toBe(true);
    // As falas do VAD vão junto com a janela: o Parakeet corta os pedaços entre elas.
    expect(transcriber.calls[0]).toEqual({ model: 'parakeet', speech: [{ startMs: 1_000, endMs: 39_000 }], threads: 5 });
    expect(ctx.saves.at(-1)?.checkpoint.model).toBe('parakeet');
    expect(JSON.parse(readFileSync(join(root, 'reunioes', id, 'transcricao.json'), 'utf8')).modelo).toBe('parakeet');

    // A próxima reunião não mede de novo.
    const next = new FakeTranscriber();
    deps.transcriber = next;
    await transcribeMeeting(deps, jobs[0]!.input, jobContext());
    expect(next.measured).toEqual([]);
  });

  it('manda o vocabulário do projeto junto com cada janela', async () => {
    vocabulary = ['SAP', 'Protheus'];
    await recordOnline();
    transcriber = new FakeTranscriber();
    deps.transcriber = transcriber;
    await transcribeMeeting(deps, jobs[0]!.input, jobContext());
    expect(transcriber.calls.length).toBeGreaterThan(0);
    for (const call of transcriber.calls) expect(call).toMatchObject({ vocabulary: ['SAP', 'Protheus'] });
  });

  it('com pouca fala não mede, e uma passada que começou no Whisper termina nele', async () => {
    benchmark = null;
    await recordOnline(40);
    deps.transcriber = transcriber = new FakeTranscriber({ speech: () => [{ startMs: 0, endMs: 5_000 }] });
    await transcribeMeeting(deps, jobs[0]!.input, jobContext());
    expect(transcriber.measured).toEqual([]);
    expect(benchmark).toBeNull();

    deps.transcriber = transcriber = new FakeTranscriber();
    const ctx = jobContext({ stage: 'trechos', model: 'turbo', windows: [{ track: 'mic', startMs: 0, endMs: 1_000 }], words: [] });
    await transcribeMeeting(deps, jobs[0]!.input, ctx);
    expect(transcriber.prepared).toEqual(['turbo']);
    expect(transcriber.calls.map((c) => c.model)).toEqual(['turbo']);
  });

  it('com o job na fila não deixa apagar o áudio, e uma reunião antiga entra na fila', async () => {
    const id = await recordOnline();
    await expect(deleteMeetingAudio(deps, 'p', id)).rejects.toThrow('ainda não terminou');
    Object.assign(jobs[0]!, { state: 'falhou' });
    await transcribeAgain(deps, 'p', id);
    expect(jobs).toHaveLength(1);
    expect(jobs[0]?.state).toBe('na-fila');
    jobs.length = 0;
    const [listed] = await transcribeAgain(deps, 'p', id);
    expect(listed?.transcript?.state).toBe('na-fila');
  });
});

describe('falantes', () => {
  /** Duas pessoas na chamada, cada uma numa fala; o microfone é você. */
  const twoOnCall = (intro: boolean) =>
    new FakeTranscriber({
      speech: (path) =>
        path.includes('sistema')
          ? [
              { startMs: 0, endMs: 1_000 },
              { startMs: 1_500, endMs: 2_500 },
            ]
          : [{ startMs: 0, endMs: 800 }],
      words: (path, window) =>
        path.includes('sistema')
          ? [
              { startMs: 100, endMs: 500, text: intro ? ' Eu sou a Ana.' : ' Oi.' },
              { startMs: 1_600, endMs: 2_000, text: intro ? ' Aqui é o Bruno.' : ' Tudo bem?' },
            ].filter((w) => w.startMs >= window.startMs && w.endMs <= window.endMs)
          : [{ startMs: 100, endMs: 400, text: ' Bom dia.' }],
    });

  const transcribeLatest = async () => {
    const ctx = jobContext();
    await transcribeMeeting(deps, jobs.at(-1)!.input, ctx);
    return ctx;
  };

  const meetingAt = async (hour: number) => {
    deps.clock = { now: () => new Date(2026, 11, 17, hour, 0) };
    return recordOnline();
  };

  it('divide os núcleos da máquina entre a transcrição e a separação de falantes (ADR-0027)', async () => {
    deps.transcriber = transcriber = twoOnCall(true);
    await recordOnline();
    await transcribeLatest();
    expect(transcriber.calls.map((c) => c.threads)).toEqual([5, 5]);
    expect(diarizer.calls.map((c) => c.options.threads)).toEqual([2]);

    machine = { cpus: 4, cores: 4, memoryGb: 8, onBattery: false, gpus: [] };
    deps.transcriber = transcriber = twoOnCall(true);
    diarizer.calls.length = 0;
    await recordOnline();
    await transcribeLatest();
    expect(transcriber.calls.map((c) => c.threads)).toEqual([3, 3]);
    expect(diarizer.calls.map((c) => c.options.threads)).toEqual([3]);
  });

  it('separa a chamada em falantes, guarda os centroides só no vozes.sqlite e sugere o nome da apresentação', async () => {
    deps.transcriber = transcriber = twoOnCall(true);
    const id = await recordOnline();
    const ctx = await transcribeLatest();
    const dir = join(root, 'reunioes', id);
    const text = readFileSync(join(dir, 'transcricao.json'), 'utf8');
    const json = JSON.parse(text);
    expect(json.segmentos.map((s: { falante: string }) => s.falante)).toEqual(['voce', 'sistema:0', 'sistema:1']);
    expect(json.falantes).toEqual({ 'sistema:0': null, 'sistema:1': null });
    // Embedding é biométrico (ADR-0018): nem a pasta do projeto nem o checkpoint o recebem.
    expect(text).not.toMatch(/centro/i);
    expect(JSON.stringify(ctx.saves)).not.toMatch(/centro/i);
    expect(voices.clusters(meetingKey(root, id)).map((c) => [c.speaker, c.channel])).toEqual([
      ['sistema:0', 'sistema'],
      ['sistema:1', 'sistema'],
    ]);

    const { speakers } = await readTranscript(deps, 'p', id);
    expect(speakers.map((s) => [s.id, s.label, s.nameable, s.suggestion])).toEqual([
      ['voce', 'Você', false, null],
      ['sistema:0', 'Falante 1', true, { name: 'Ana', source: 'apresentacao', sure: false }],
      ['sistema:1', 'Falante 2', true, { name: 'Bruno', source: 'apresentacao', sure: false }],
    ]);
  });

  it('a fala corrigida fica com o original à parte, faz commit e sobrevive a transcrever de novo', async () => {
    deps.transcriber = transcriber = twoOnCall(true);
    const id = await recordOnline();
    await transcribeLatest();
    const dir = join(root, 'reunioes', id);
    const input = { projectId: 'p', meetingId: id, line: 2, current: 'Aqui é o Bruno.', text: ' Aqui é  o Breno. ', speaker: 'sistema:0' };
    const { lines } = await correctLine(deps, input);
    expect(lines[2]).toMatchObject({ text: 'Aqui é o Breno.', speaker: 'sistema:0', start: 1.6, original: { text: 'Aqui é o Bruno.', speaker: 'sistema:1' } });
    expect(lines[1]?.original).toBeUndefined();
    expect(commits.at(-1)).toMatchObject({ paths: [`reunioes/${id}`], message: `reunioes: corrige a transcrição de ${id}` });
    expect(readFileSync(join(dir, 'transcricao.md'), 'utf8')).toContain('Aqui é o Breno.');
    expect(readFileSync(join(dir, 'correcoes.json'), 'utf8')).toContain('Aqui é o Bruno.');

    // A tela aberta antes da correção não corrige às cegas, e a fala não some.
    await expect(correctLine(deps, input)).rejects.toThrow('A transcrição mudou');
    await expect(correctLine(deps, { ...input, current: 'Aqui é o Breno.', text: ' ' })).rejects.toThrow('vazia');
    await expect(correctLine(deps, { ...input, current: 'Aqui é o Breno.', speaker: 'sistema:7' })).rejects.toThrow('não está na reunião');

    Object.assign(jobs.at(-1)!, { state: 'pronto' });
    await transcribeAgain(deps, 'p', id);
    await transcribeLatest();
    expect((await readTranscript(deps, 'p', id)).lines[2]).toEqual(lines[2]);

    const undone = await correctLine(deps, { ...input, current: 'Aqui é o Breno.', text: 'Aqui é o Bruno.', speaker: 'sistema:1' });
    expect(undone.lines[2]).toMatchObject({ text: 'Aqui é o Bruno.', speaker: 'sistema:1' });
    expect(undone.lines[2]?.original).toBeUndefined();
  });

  it('dar nome enquanto a transcrição refeita é gravada não perde o nome', async () => {
    const id = await recordOnline();
    await transcribeLatest();
    Object.assign(jobs.at(-1)!, { state: 'pronto' });
    await transcribeAgain(deps, 'p', id);
    // Um `.json` idêntico não é gravado de novo.
    const json = join(root, 'reunioes', id, 'transcricao.json');
    writeFileSync(json, `${readFileSync(json, 'utf8')}\n`);
    const write = deps.files.writeText.bind(deps.files);
    let naming: Promise<unknown> | undefined;
    vi.spyOn(deps.files, 'writeText').mockImplementation(async (path, text) => {
      // O pedido chega com a transcrição já lida e ainda não gravada, e tem tempo de sobra para terminar antes.
      if (!naming) {
        naming = nameSpeakers(deps, { projectId: 'p', meetingId: id, names: { 'sistema:0': 'Ana' } });
        await Promise.race([naming, new Promise((done) => setTimeout(done, 1000))]);
      }
      return write(path, text);
    });
    await transcribeLatest();
    expect(naming).toBeDefined();
    await naming;
    expect((await readTranscript(deps, 'p', id)).speakers[1]?.name).toBe('Ana');
    expect(readFileSync(join(root, 'reunioes', id, 'transcricao.md'), 'utf8')).toContain('**Ana**');
  });

  it('correções estragadas não são apagadas nem impedem a transcrição', async () => {
    const id = await recordOnline();
    const path = join(root, 'reunioes', id, 'correcoes.json');
    writeFileSync(path, '{ quebrado');
    await transcribeLatest();
    expect(notices.at(-1)).toContain('correcoes.json está estragado');
    await expect(correctLine(deps, { projectId: 'p', meetingId: id, line: 0, current: 'mic.', text: 'x', speaker: 'voce' })).rejects.toThrow('estragado');
    expect(readFileSync(path, 'utf8')).toBe('{ quebrado');
  });

  it('o número de pessoas do meta.yaml vai para o clustering', async () => {
    const id = await recordOnline();
    const meta = join(root, 'reunioes', id, 'meta.yaml');
    writeFileSync(meta, `${readFileSync(meta, 'utf8').trimEnd()}\nspeakers:\n  sistema: 3\n`);
    await transcribeLatest();
    expect(diarizer.calls.map((c) => c.options.speakers)).toEqual([3]);
  });

  it('a redução de ruído só entra ligada nas configurações', async () => {
    await meetingAt(14);
    await transcribeLatest();
    denoise = true;
    await meetingAt(15);
    await transcribeLatest();
    expect(diarizer.calls.map((c) => c.options.denoise)).toEqual([false, true]);
  });

  it('transcrever de novo mantém os nomes que a pessoa deu', async () => {
    deps.transcriber = transcriber = twoOnCall(true);
    const id = await meetingAt(14);
    await transcribeLatest();
    await nameSpeakers(deps, { projectId: 'p', meetingId: id, names: { 'sistema:0': 'Marta', 'sistema:1': 'Caio' } });
    Object.assign(jobs.at(-1)!, { state: 'pronto' });
    await transcribeAgain(deps, 'p', id);
    await transcribeLatest();
    expect((await readTranscript(deps, 'p', id)).speakers.map((s) => s.label)).toEqual(['Você', 'Marta', 'Caio']);
    expect(readFileSync(join(root, 'reunioes', id, 'transcricao.md'), 'utf8')).toContain('**Marta**');
  });

  it('dar nome salva a voz, e na reunião seguinte o nome vem pela voz', async () => {
    deps.transcriber = transcriber = twoOnCall(true);
    const first = await meetingAt(14);
    await transcribeLatest();
    const named = await nameSpeakers(deps, { projectId: 'p', meetingId: first, names: { 'sistema:0': 'Ana', 'sistema:1': 'Bruno', voce: 'Eu' } });
    expect(named.speakers.map((s) => s.label)).toEqual(['Você', 'Ana', 'Bruno']);
    expect(named.lines.map((l) => l.speaker)).toEqual(['voce', 'sistema:0', 'sistema:1']);
    expect(commits.at(-1)?.message).toBe(`reunioes: dá nome aos falantes de ${first}`);
    expect(readFileSync(join(root, 'reunioes', first, 'transcricao.md'), 'utf8')).toContain('**Ana**');
    expect(listVoices(deps).map((v) => [v.name, v.channel, v.meetings])).toEqual([
      ['Ana', 'sistema', 1],
      ['Bruno', 'sistema', 1],
    ]);

    deps.transcriber = transcriber = twoOnCall(false);
    const second = await meetingAt(15);
    await transcribeLatest();
    const { speakers } = await readTranscript(deps, 'p', second);
    expect(speakers.slice(1).map((s) => s.suggestion)).toEqual([
      { name: 'Ana', source: 'voz', sure: true },
      { name: 'Bruno', source: 'voz', sure: true },
    ]);
    // Confirmar acima do limiar alto conta mais uma reunião para a voz.
    await nameSpeakers(deps, { projectId: 'p', meetingId: second, names: { 'sistema:0': 'ana' } });
    expect(listVoices(deps).find((v) => v.name === 'Ana')?.meetings).toBe(2);

    // Apagar a voz: ela deixa de ser sugerida.
    const left = deleteVoice(deps, listVoices(deps).find((v) => v.name === 'Bruno')!.id);
    expect(left.map((v) => v.name)).toEqual(['Ana']);
    const after = await readTranscript(deps, 'p', second);
    expect(after.speakers[2]?.suggestion).toBeNull();
  });

  it('na faixa de dúvida a tela pergunta, e confirmar não mexe na voz salva', async () => {
    const first = await meetingAt(14);
    await transcribeLatest();
    await nameSpeakers(deps, { projectId: 'p', meetingId: first, names: { 'sistema:0': 'Ana' } });
    const saved = voices.voices()[0]!;

    // Mesma pessoa? A voz da segunda reunião fica a uns 0,64 da salva.
    deps.diarizer = diarizer = new FakeDiarizer({ centroid: (_p, n) => (n === 0 ? [1, 1.2, 0, 0, 0, 0, 0, 0] : [0, 0, 1, 0, 0, 0, 0, 0]) });
    const second = await meetingAt(15);
    await transcribeLatest();
    const { speakers } = await readTranscript(deps, 'p', second);
    expect(speakers[1]?.suggestion).toEqual({ name: 'Ana', source: 'voz', sure: false });
    await nameSpeakers(deps, { projectId: 'p', meetingId: second, names: { 'sistema:0': 'Ana' } });
    expect(voices.voices()).toEqual([saved]);
  });

  it('um nome vazio tira o nome, e o mesmo nome de novo não conta outra reunião', async () => {
    const id = await recordOnline();
    await transcribeLatest();
    await nameSpeakers(deps, { projectId: 'p', meetingId: id, names: { 'sistema:0': 'Ana' } });
    await nameSpeakers(deps, { projectId: 'p', meetingId: id, names: { 'sistema:0': ' Ana ' } });
    expect(listVoices(deps)[0]?.meetings).toBe(1);
    const cleared = await nameSpeakers(deps, { projectId: 'p', meetingId: id, names: { 'sistema:0': null } });
    expect(cleared.speakers[1]).toMatchObject({ label: 'Falante 1', name: null });
    // A voz salva continua: tirar o nome desta reunião não apaga a pessoa.
    expect(listVoices(deps)).toHaveLength(1);
  });

  describe('a mesma reunião conta uma vez para a voz', () => {
    const name = (id: string, names: Record<string, string | null>) => nameSpeakers(deps, { projectId: 'p', meetingId: id, names });
    /** Ana já vem de outra reunião, para a voz ter uma média a mexer. */
    beforeEach(async () => {
      deps.transcriber = transcriber = twoOnCall(true);
      const first = await meetingAt(13);
      await transcribeLatest();
      await name(first, { 'sistema:0': 'Ana' });
      deps.diarizer = diarizer = new FakeDiarizer({ centroid: (_p, n) => [1, 0.1 * (n + 1), 0, 0, 0, 0, 0, 0] });
    });

    it.each(['transcricao.json', 'transcricao.md'])('quando %s falha e a pessoa repete', async (file) => {
      const id = await meetingAt(14);
      await transcribeLatest();
      const before = voices.voices();
      const write = deps.files.writeText.bind(deps.files);
      const spy = vi.spyOn(deps.files, 'writeText').mockImplementation(async (path, text) => {
        if (path.endsWith(file)) throw new Error('EBUSY: resource busy or locked');
        return write(path, text);
      });
      await expect(name(id, { 'sistema:0': 'Ana' })).rejects.toThrow('EBUSY');
      // Sem o nome gravado, a voz também não mudou.
      if (file === 'transcricao.json') expect(voices.voices()).toEqual(before);
      spy.mockRestore();
      await name(id, { 'sistema:0': 'Ana' });
      expect(voices.voices()[0]?.meetings).toBe(2);
    });

    it('quando a separação partiu a pessoa em dois falantes, no mesmo pedido ou depois', async () => {
      const id = await meetingAt(14);
      await transcribeLatest();
      await name(id, { 'sistema:0': 'Ana', 'sistema:1': 'ana' });
      expect(voices.voices()[0]?.meetings).toBe(2);
      const other = await meetingAt(15);
      await transcribeLatest();
      await name(other, { 'sistema:0': 'Ana' });
      await name(other, { 'sistema:0': 'Ana', 'sistema:1': 'Ana' });
      expect(voices.voices()[0]?.meetings).toBe(3);
    });

    it('o falante de voz pouco parecida não conta, e não impede o outro de contar', async () => {
      deps.diarizer = diarizer = new FakeDiarizer({ centroid: (_p, n) => (n === 0 ? [1, 1.2, 0, 0, 0, 0, 0, 0] : [1, 0.1, 0, 0, 0, 0, 0, 0]) });
      const id = await meetingAt(14);
      await transcribeLatest();
      await name(id, { 'sistema:0': 'Ana' });
      expect(voices.voices()[0]?.meetings).toBe(1);
      await name(id, { 'sistema:0': 'Ana', 'sistema:1': 'Ana' });
      expect(voices.voices()[0]?.meetings).toBe(2);
    });

    it('quando dois pedidos iguais chegam juntos', async () => {
      const id = await meetingAt(14);
      await transcribeLatest();
      await Promise.all([name(id, { 'sistema:0': 'Ana' }), name(id, { 'sistema:0': 'Ana' })]);
      expect(voices.voices()[0]?.meetings).toBe(2);
    });

    it('se a voz não grava, o nome também não fica, e repetir conta a voz', async () => {
      const id = await meetingAt(14);
      await transcribeLatest();
      vi.spyOn(voices, 'saveVoice').mockImplementationOnce(() => {
        throw new Error('database or disk is full');
      });
      const dir = join(root, 'reunioes', id);
      const json = readFileSync(join(dir, 'transcricao.json'), 'utf8');
      const files = readdirSync(dir);
      writeFileSync(join(dir, 'transcricao.md'), 'editado pela pessoa');
      await expect(name(id, { 'sistema:0': 'Ana' })).rejects.toThrow('disk is full');
      expect(readFileSync(join(dir, 'transcricao.json'), 'utf8')).toBe(json);
      expect(readFileSync(join(dir, 'transcricao.md'), 'utf8')).toBe('editado pela pessoa');
      expect(readdirSync(dir)).toEqual(files);
      expect((await readTranscript(deps, 'p', id)).speakers[1]?.name).toBeNull();
      await name(id, { 'sistema:0': 'Ana' });
      expect(voices.voices()[0]?.meetings).toBe(2);
    });

    it('se a segunda voz não grava, a primeira também não conta, e repetir conta as duas uma vez', async () => {
      deps.diarizer = diarizer = new FakeDiarizer({ centroid: (_p, n) => (n === 0 ? [1, 0.1, 0, 0, 0, 0, 0, 0] : [0, 0, 1, 0, 0, 0, 0, 0]) });
      const id = await meetingAt(14);
      await transcribeLatest();
      const before = voices.voices();
      const save = voices.saveVoice.bind(voices);
      const spy = vi.spyOn(voices, 'saveVoice').mockImplementation((voice) => {
        if (voice.name === 'Bruno') throw new Error('database or disk is full');
        save(voice);
      });
      await expect(name(id, { 'sistema:0': 'Ana', 'sistema:1': 'Bruno' })).rejects.toThrow('disk is full');
      expect(voices.voices()).toEqual(before);
      spy.mockRestore();
      await name(id, { 'sistema:0': 'Ana', 'sistema:1': 'Bruno' });
      expect(voices.voices().map((v) => [v.name, v.meetings])).toEqual([['Ana', 2], ['Bruno', 1]]);
    });

  });

  it('a voz salva com outro modelo de embedding não é sugerida, e dar o nome de novo troca por ela (ADR-0028)', async () => {
    const first = await meetingAt(14);
    await transcribeLatest();
    await nameSpeakers(deps, { projectId: 'p', meetingId: first, names: { 'sistema:0': 'Ana' } });
    expect(listVoices(deps)[0]).toMatchObject({ name: 'Ana', outdated: false });

    // A mesma voz, tirada por outro modelo: o vetor não se compara com o salvo.
    deps.diarizer = diarizer = new FakeDiarizer({ model: 'outro' });
    expect(listVoices(deps)[0]?.outdated).toBe(true);
    const second = await meetingAt(15);
    await transcribeLatest();
    const { speakers } = await readTranscript(deps, 'p', second);
    expect(speakers[1]?.suggestion).toBeNull();
    await nameSpeakers(deps, { projectId: 'p', meetingId: second, names: { 'sistema:0': 'Ana' } });
    expect(voices.voices()).toMatchObject([{ name: 'Ana', model: 'outro', meetings: 1 }]);
    expect(listVoices(deps)[0]?.outdated).toBe(false);

    // Um nome dado na reunião de antes da troca não devolve a voz ao modelo antigo.
    await nameSpeakers(deps, { projectId: 'p', meetingId: first, names: { 'sistema:0': '' } });
    await nameSpeakers(deps, { projectId: 'p', meetingId: first, names: { 'sistema:0': 'Ana' } });
    expect(voices.voices()).toMatchObject([{ name: 'Ana', model: 'outro', meetings: 1 }]);
  });

  it('na híbrida separa as duas trilhas, e uma queda na segunda retoma sem refazer o Whisper nem a primeira', async () => {
    const meeting = await startRecording(deps, { projectId: 'p', mode: 'hibrida', headphones: true, micLabel: 'Mesa' });
    for (let i = 0; i < 3; i++)
      await appendAudioChunk(deps, { meetingId: meeting.id, sampleIndex: i * 16_000, perfNow: i * 1000, mic: SECOND, sistema: SECOND });
    await stopRecording(deps, { meetingId: meeting.id, notes: [] });

    const first = jobContext();
    const original = diarizer.diarize.bind(diarizer);
    diarizer.diarize = async (path, options, signal) => {
      if (path.includes('sistema')) throw new Error('o processo da diarização caiu');
      return original(path, options, signal);
    };
    await expect(transcribeMeeting(deps, jobs[0]!.input, first)).rejects.toThrow('caiu');
    const saved = first.saves.at(-1)!.checkpoint;
    expect(saved.stage).toBe('falantes');
    expect(Object.keys(saved.speakers ?? {})).toEqual(['mic']);

    diarizer.diarize = original;
    diarizer.calls.length = 0;
    transcriber.windows.length = 0;
    await transcribeMeeting(deps, jobs[0]!.input, jobContext(saved));
    expect(transcriber.windows).toEqual([]);
    expect(diarizer.calls.map((c) => c.wavPath)).toEqual([join(root, 'reunioes', meeting.id, 'sistema.wav')]);
    const { speakers } = await readTranscript(deps, 'p', meeting.id);
    expect(speakers.map((s) => s.label)).toEqual(['Na sala 1', 'Na chamada 1']);
    expect(voices.clusters(meetingKey(root, meeting.id)).map((c) => c.channel)).toEqual(['microfone', 'sistema']);
  });
});
