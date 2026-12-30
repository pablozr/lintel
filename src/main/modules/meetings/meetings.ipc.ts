import {
  meetingsChannels,
  type AudioChunk,
  type CorrectEverywhereInput,
  type CorrectLineInput,
  type MeetingMode,
  type MeetingNote,
  type NameSpeakersInput,
  type RecordingPrefs,
  type StartRecordingInput,
} from '../../../shared/contracts';
import { MAX_LINE_LENGTH } from '../../../shared/replace-words';
import { expectString, type IpcRegistry } from '../../platform/ipc';
import type { MeetingsDeps } from './ports';
import { chooseRecording } from './usecases/choose-recording';
import { chooseTranscript } from './usecases/choose-transcript';
import { cancelRecordingImport, importRecording } from './usecases/import-recording';
import { importTranscript } from './usecases/import-transcript';
import { addExampleMeeting } from './usecases/add-example-meeting';
import { appendAudioChunk } from './usecases/append-audio-chunk';
import { backUpVoices } from './usecases/back-up-voices';
import { correctEverywhere } from './usecases/correct-everywhere';
import { correctLine } from './usecases/correct-line';
import { deleteExpiredAudio } from './usecases/delete-expired-audio';
import { deleteMeetingAudio } from './usecases/delete-meeting-audio';
import { deleteVoice } from './usecases/delete-voice';
import { downloadVoiceModels } from './usecases/download-voice-models';
import { listExpiredAudio } from './usecases/list-expired-audio';
import { listMeetings } from './usecases/list-meetings';
import { listVoices } from './usecases/list-voices';
import { nameSpeakers } from './usecases/name-speakers';
import { readMeeting } from './usecases/read-meeting';
import { readMeetingWaveform } from './usecases/read-meeting-waveform';
import { readTranscript } from './usecases/read-transcript';
import { readVoiceModels } from './usecases/read-voice-models';
import { restoreVoices } from './usecases/restore-voices';
import { saveRecordingPrefs } from './usecases/save-recording-prefs';
import { startRecording } from './usecases/start-recording';
import { stopRecording } from './usecases/stop-recording';
import { transcribeAgain } from './usecases/transcribe-again';

const MODES: MeetingMode[] = ['online', 'presencial', 'hibrida'];

export function registerMeetingsIpc(ipc: IpcRegistry, deps: MeetingsDeps): void {
  ipc.handle(meetingsChannels.list, (_e, projectId) => listMeetings(deps, expectString(projectId, 'projeto')));
  ipc.handle(meetingsChannels.summary, (_e, projectId, meetingId) =>
    readMeeting(deps, expectString(projectId, 'projeto'), expectString(meetingId, 'reunião')),
  );
  ipc.handle(meetingsChannels.start, (_e, input) => startRecording(deps, toStartInput(input)));
  ipc.handle(meetingsChannels.chunk, (_e, chunk) => appendAudioChunk(deps, toChunk(chunk)));
  ipc.handle(meetingsChannels.stop, (_e, input) => {
    const { meetingId, notes } = (input ?? {}) as Record<string, unknown>;
    return stopRecording(deps, { meetingId: expectString(meetingId, 'reunião'), notes: toNotes(notes) });
  });
  ipc.handle(meetingsChannels.deleteAudio, (_e, projectId, meetingId) =>
    deleteMeetingAudio(deps, expectString(projectId, 'projeto'), expectString(meetingId, 'reunião')),
  );
  ipc.handle(meetingsChannels.expiredAudio, (_e, projectId) => listExpiredAudio(deps, expectString(projectId, 'projeto')));
  ipc.handle(meetingsChannels.deleteExpiredAudio, (_e, projectId, meetingIds) => {
    if (!Array.isArray(meetingIds)) throw new TypeError('Lista de reuniões inválida.');
    return deleteExpiredAudio(deps, expectString(projectId, 'projeto'), meetingIds.map((id) => expectString(id, 'reunião')));
  });
  ipc.handle(meetingsChannels.transcribe, (_e, projectId, meetingId) =>
    transcribeAgain(deps, expectString(projectId, 'projeto'), expectString(meetingId, 'reunião')),
  );
  ipc.handle(meetingsChannels.transcript, (_e, projectId, meetingId) =>
    readTranscript(deps, expectString(projectId, 'projeto'), expectString(meetingId, 'reunião')),
  );
  ipc.handle(meetingsChannels.waveform, (_e, projectId, meetingId) =>
    readMeetingWaveform(deps, expectString(projectId, 'projeto'), expectString(meetingId, 'reunião')),
  );
  ipc.handle(meetingsChannels.nameSpeakers, (_e, input) => nameSpeakers(deps, toNames(input)));
  ipc.handle(meetingsChannels.correctLine, (_e, input) => correctLine(deps, toCorrection(input)));
  ipc.handle(meetingsChannels.correctEverywhere, (_e, input) => correctEverywhere(deps, toReplacement(input)));
  ipc.handle(meetingsChannels.voices, () => listVoices(deps));
  ipc.handle(meetingsChannels.deleteVoice, (_e, voiceId) => deleteVoice(deps, expectString(voiceId, 'voz')));
  ipc.handle(meetingsChannels.backUpVoices, (_e, password) => backUpVoices(deps, expectString(password, 'senha')));
  ipc.handle(meetingsChannels.restoreVoices, (_e, password) => restoreVoices(deps, expectString(password, 'senha')));
  ipc.handle(meetingsChannels.models, () => readVoiceModels(deps));
  ipc.handle(meetingsChannels.downloadModels, () => downloadVoiceModels(deps));
  ipc.handle(meetingsChannels.chooseTranscript, (_e, id) => chooseTranscript(deps, expectString(id, 'projeto')));
  ipc.handle(meetingsChannels.importTranscript, (_e, id, startedAt) =>
    importTranscript(deps, expectString(id, 'projeto'), expectString(startedAt, 'data')),
  );
  ipc.handle(meetingsChannels.chooseRecording, (_e, id) => chooseRecording(deps, expectString(id, 'projeto')));
  ipc.handle(meetingsChannels.importRecording, (event, id, startedAt) =>
    importRecording(deps, expectString(id, 'projeto'), expectString(startedAt, 'data'), (fraction) => {
      const { sender } = event as { sender: { isDestroyed(): boolean; send(channel: string, payload: number): void } };
      if (!sender.isDestroyed()) sender.send(meetingsChannels.importProgress, fraction);
    }),
  );
  ipc.handle(meetingsChannels.cancelImport, () => cancelRecordingImport(deps));
  ipc.handle(meetingsChannels.addExample, (_e, projectId) => addExampleMeeting(deps, expectString(projectId, 'projeto')));
  ipc.handle(meetingsChannels.prefs, (_e, next) =>
    next === undefined ? deps.prefs.get() : saveRecordingPrefs(deps, toPrefs(next)),
  );
}

function toMode(value: unknown): MeetingMode {
  if (!MODES.includes(value as MeetingMode)) throw new TypeError(`Modo de reunião desconhecido: ${String(value)}`);
  return value as MeetingMode;
}

function toStartInput(value: unknown): StartRecordingInput {
  const { projectId, mode, headphones, micLabel } = (value ?? {}) as Record<string, unknown>;
  return {
    projectId: expectString(projectId, 'projeto'),
    mode: toMode(mode),
    headphones: headphones === true,
    micLabel: typeof micLabel === 'string' ? micLabel : '',
  };
}

function toChunk(value: unknown): AudioChunk {
  const { meetingId, sampleIndex, perfNow, mic, sistema } = (value ?? {}) as Record<string, unknown>;
  if (!(mic instanceof ArrayBuffer)) throw new TypeError('O pedaço precisa trazer o áudio do microfone.');
  if (sistema !== null && !(sistema instanceof ArrayBuffer)) throw new TypeError('Áudio do sistema inválido.');
  if (typeof sampleIndex !== 'number' || typeof perfNow !== 'number') throw new TypeError('Pedaço sem contador.');
  return { meetingId: expectString(meetingId, 'reunião'), sampleIndex, perfNow, mic, sistema };
}

function toNotes(value: unknown): MeetingNote[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((n: unknown) => {
    const { at, text } = (n ?? {}) as Record<string, unknown>;
    return typeof at === 'number' && typeof text === 'string' ? [{ at, text }] : [];
  });
}

function toNames(value: unknown): NameSpeakersInput {
  const { projectId, meetingId, names } = (value ?? {}) as Record<string, unknown>;
  const out: Record<string, string | null> = {};
  for (const [id, name] of Object.entries(names && typeof names === 'object' ? names : {}))
    if (typeof name === 'string' || name === null) out[id] = name;
  return { projectId: expectString(projectId, 'projeto'), meetingId: expectString(meetingId, 'reunião'), names: out };
}

function toCorrection(value: unknown): CorrectLineInput {
  const { projectId, meetingId, line, current, text, speaker } = (value ?? {}) as Record<string, unknown>;
  if (!Number.isInteger(line) || typeof current !== 'string' || typeof text !== 'string') throw new TypeError('Correção inválida.');
  return {
    projectId: expectString(projectId, 'projeto'),
    meetingId: expectString(meetingId, 'reunião'),
    line: line as number,
    current,
    text,
    speaker: expectString(speaker, 'falante'),
  };
}

function toReplacement(value: unknown): CorrectEverywhereInput {
  const { projectId, meetingId, term, replacement, caseSensitive, lines } = (value ?? {}) as Record<string, unknown>;
  const invalid = () => new TypeError('Troca inválida.');
  if (typeof term !== 'string' || typeof replacement !== 'string' || typeof caseSensitive !== 'boolean' || !Array.isArray(lines))
    throw invalid();
  if (term.length > MAX_LINE_LENGTH || replacement.length > MAX_LINE_LENGTH) throw invalid();
  return {
    projectId: expectString(projectId, 'projeto'),
    meetingId: expectString(meetingId, 'reunião'),
    term,
    replacement,
    caseSensitive,
    lines: lines.map((item: unknown) => {
      const { line, current } = (item ?? {}) as Record<string, unknown>;
      if (!Number.isInteger(line) || (line as number) < 0 || typeof current !== 'string') throw invalid();
      return { line: line as number, current };
    }),
  };
}

function toPrefs(value: unknown): RecordingPrefs {
  const { mode, micId, headphones } = (value ?? {}) as Record<string, unknown>;
  return { mode: toMode(mode), micId: typeof micId === 'string' ? micId : null, headphones: headphones === true };
}
