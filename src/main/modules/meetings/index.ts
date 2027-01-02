// API pública do módulo meetings. Outros módulos importam só daqui (ADR-0004).
export { prewarmPhysicalCores, readMachine } from './adapters/electron-machine';
export { DialogRecordingFile } from './adapters/dialog-recording-file';
export { DialogTranscriptFile } from './adapters/dialog-transcript-file';
export { DialogVoiceBackupFile } from './adapters/dialog-voice-backup-file';
export { FakeDiarizer } from './adapters/fake-diarizer';
export { FakeLiveTranscriber } from './adapters/fake-live-transcriber';
export { FakeTranscriber } from './adapters/fake-transcriber';
export { FsMeetingFiles } from './adapters/fs-meeting-files';
export { GitMeetingCommits } from './adapters/git-meeting-commits';
export { MemoryVoiceStore } from './adapters/memory-voice-store';
export { NoEchoCanceller } from './adapters/no-echo-canceller';
export { ParakeetTranscriber } from './adapters/parakeet-transcriber';
export { ScryptVoiceVault } from './adapters/scrypt-voice-vault';
export { SherpaDiarizer } from './adapters/sherpa-diarizer';
export { SqliteVoiceStore } from './adapters/sqlite-voice-store';
export { TinyAsrLiveTranscriber } from './adapters/tinyasr-live-transcriber';
export { WebRtcEchoCanceller } from './adapters/webrtc-echo-canceller';
export { WhisperTranscriber } from './adapters/whisper-transcriber';
export { planWork, type MachineInfo } from './domain/machine';
export { MEETINGS_FOLDER } from './domain/meeting';
export { matchesTerms, searchTerms } from './domain/search';
export {
  quotableSegments,
  readTranscriptJson,
  transcriptFiles,
  transcriptMarkdown,
  type QuotableSegment,
  type TranscribeCheckpoint,
} from './domain/transcript';
export { registerMeetingsIpc } from './meetings.ipc';
export { recordingError } from './domain/audio-import';
export type { AudioDecoding, RecordingFile, Diarizer, LiveTranscriber, MeetingsDeps, TranscribeInput, Transcriber, TranscriptFile, VoiceBackupFile } from './ports';
export { cancelRecordingImport } from './usecases/import-recording';
export { meetingInProgress } from './usecases/meeting-in-progress';
export { readMeetingAudio } from './usecases/read-meeting-audio';
export { recoverRecordings } from './usecases/recover-recordings';
export { TRANSCRIBE_JOB, transcribeMeeting } from './usecases/transcribe-meeting';
export { fsMeetingSignature } from './adapters/fs-meeting-signature';
export { SqliteSearchIndex } from './adapters/sqlite-search-index';
export type { SearchDeps } from './ports/search';
export { registerSearchIpc } from './search.ipc';
export { syncSearchIndex } from './usecases/sync-search-index';
export { folderGone, FsDraftStore } from './adapters/fs-draft-store';
export type { DraftDeps } from './ports/drafts';
export { registerDraftsIpc } from './drafts.ipc';
export { dropOpenDrafts } from './usecases/drop-open-drafts';
export { regMicrophoneReader } from './adapters/reg-microphone';
export type { MicrophoneUsageReader } from './ports/call-detection';
export { watchCalls, type CallWatcher } from './usecases/watch-calls';
