import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { planWindows } from '../domain/transcript';
import type { DraftLine } from '../../../../shared/contracts';
import type { MeetingsDeps } from '../ports';
import { appendAudioChunk } from '../usecases/append-audio-chunk';
import { startRecording } from '../usecases/start-recording';
import { stopRecording } from '../usecases/stop-recording';
import { transcribeMeeting } from '../usecases/transcribe-meeting';
import { FakeDiarizer } from './fake-diarizer';
import { FakeLiveTranscriber } from './fake-live-transcriber';
import { MemoryVoiceStore } from './memory-voice-store';
import { FsMeetingFiles } from './fs-meeting-files';
import { WhisperTranscriber } from './whisper-transcriber';

// Roda o whisper.cpp de verdade: precisa de `npm run fetch:whisper`, de uma pasta com o
// ggml-small-q5_1 e o Silero (LINTEL_WHISPER_MODELS) e de um WAV 16 kHz com fala em português
// (LINTEL_WHISPER_WAV). Fora disso, é pulado: não roda no CI.
const models = process.env['LINTEL_WHISPER_MODELS'];
const wav = process.env['LINTEL_WHISPER_WAV'];
const bin = join(__dirname, '../../../../../resources/whisper');
const ready = Boolean(models && wav && existsSync(join(bin, 'whisper-cli.exe')));

describe.skipIf(!ready)('WhisperTranscriber (whisper.cpp de verdade)', () => {
  it('acha a fala com o VAD e transcreve com tempo por palavra', async () => {
    const whisper = new WhisperTranscriber(bin, models!);
    const signal = new AbortController().signal;
    await whisper.prepare('small', () => undefined, signal);
    const speech = await whisper.speech(wav!, signal);
    expect(speech.length).toBeGreaterThan(0);
    const [window] = planWindows('mic', speech, speech.at(-1)!.endMs + 1_000);
    const words = await whisper.transcribe(wav!, window!, { model: 'small' }, signal);
    expect(words.length).toBeGreaterThan(5);
    expect(words.every((w) => w.endMs >= w.startMs && w.startMs >= window!.startMs)).toBe(true);
    console.log(words.map((w) => w.text).join('').trim());
  }, 120_000);

  it('mede o small sem contar a carga do modelo', async () => {
    const whisper = new WhisperTranscriber(bin, models!);
    const signal = new AbortController().signal;
    const ms = await whisper.measure(wav!, { startMs: 0, endMs: 30_000 }, 'small', signal);
    console.log(`small: ${ms} ms por bloco de 30 s`);
    expect(ms).toBeGreaterThan(100);
    expect(ms).toBeLessThan(120_000);
  }, 120_000);

  it('baixa o que falta continuando o .part, e confere o hash', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'lintel-modelos-'));
    try {
      copyFileSync(join(models!, 'ggml-small-q5_1.bin'), join(dir, 'ggml-small-q5_1.bin'));
      // Um download do VAD que parou no meio.
      const vad = readFileSync(join(models!, 'ggml-silero-v6.2.0.bin'));
      writeFileSync(join(dir, 'ggml-silero-v6.2.0.bin.part'), vad.subarray(0, 300_000));
      const progress: number[] = [];
      await new WhisperTranscriber(bin, dir).prepare('small', (f) => progress.push(f), new AbortController().signal);
      expect(statSync(join(dir, 'ggml-silero-v6.2.0.bin')).size).toBe(vad.length);
      expect(progress.at(-1)).toBe(1);
      expect(progress[0]).toBeGreaterThan(0.3);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 60_000);

  it('retoma uma passada iniciada no Whisper small e transcreve fala de verdade', async () => {
    const root = mkdtempSync(join(tmpdir(), 'lintel-passada-'));
    try {
      const dir = join(root, 'reunioes', '2026-12-17-1430');
      const files = new FsMeetingFiles();
      await files.writeMeta(dir, {
        id: '2026-12-17-1430',
        mode: 'online',
        headphones: true,
        micLabel: '',
        startedAt: '2026-12-17T17:30:00.000Z',
        endedAt: '2026-12-17T17:31:00.000Z',
        durationSec: (statSync(wav!).size - 44) / 32_000,
        interrupted: false,
      });
      copyFileSync(wav!, join(dir, 'mic.wav'));
      const deps = {
        files,
        git: { commit: async () => undefined, retry: async () => false },
        transcriber: new WhisperTranscriber(bin, models!),
        notify: () => undefined,
        denoise: () => false,
        diarizer: new FakeDiarizer(),
        voices: new MemoryVoiceStore(),
        vocabulary: async () => [],
        benchmark: { get: () => ({ model: 'small', live: false, rtf: {}, measuredAt: '' }) },
        machine: async () => ({ cpus: 8, cores: 8, memoryGb: 16, onBattery: false, gpus: [] }),
      } as unknown as MeetingsDeps;
      const saves: number[] = [];
      await transcribeMeeting(
        deps,
        { projectDir: root, meetingId: '2026-12-17-1430' },
        { checkpoint: { stage: 'modelo', model: 'small', windows: null, words: [] }, save: (_cp, progress) => void saves.push(progress), signal: new AbortController().signal },
      );
      const markdown = readFileSync(join(dir, 'transcricao.md'), 'utf8');
      console.log(markdown);
      expect(markdown).toMatch(/\*\*Você\*\* `00:0\d`/);
      expect(markdown.toLowerCase()).toContain('agenda');
      expect(saves.at(-1)).toBe(1);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }, 120_000);

  it('o rascunho ao vivo transcreve a gravação em pedaços enquanto ela cresce', async () => {
    const root = mkdtempSync(join(tmpdir(), 'lintel-ao-vivo-'));
    try {
      const deps = {
        files: new FsMeetingFiles(),
        git: { commit: async () => undefined, retry: async () => false },
        projectDir: () => root,
        recordings: new Map(),
        clock: { now: () => new Date(2026, 11, 17, 14, 30) },
        transcriber: new WhisperTranscriber(bin, models!),
        live: new FakeLiveTranscriber({ missingBytes: 1 }),
        transcripts: { enqueue: () => undefined },
        benchmark: { get: () => ({ model: 'small', live: true, rtf: {}, measuredAt: '' }) },
      } as unknown as MeetingsDeps;
      const meeting = await startRecording(deps, { projectId: 'p', mode: 'presencial', headphones: false, micLabel: '' });
      const audio = readFileSync(wav!).subarray(44);
      const lines: DraftLine[] = [];
      for (let at = 0; at < audio.length; at += 32_000) {
        const mic = Uint8Array.from(audio.subarray(at, at + 32_000)).buffer;
        lines.push(...(await appendAudioChunk(deps, { meetingId: meeting.id, sampleIndex: at / 2, perfNow: 0, mic, sistema: null })).draft);
        // Uma máquina rápida: o pedaço em curso termina antes do próximo segundo.
        while (deps.recordings.get(meeting.id)?.live?.busy) await new Promise((r) => setTimeout(r, 50));
      }
      await stopRecording(deps, { meetingId: meeting.id, notes: [] });
      console.log(lines.map((l) => `${l.at.toFixed(1)} ${l.text}`).join(' | '));
      expect(lines.length).toBeGreaterThan(1);
      expect(lines.map((l) => l.text).join(' ').toLowerCase()).toContain('agenda');
      expect(lines.every((l, i) => i === 0 || l.at > lines[i - 1]!.at)).toBe(true);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }, 300_000);
});
