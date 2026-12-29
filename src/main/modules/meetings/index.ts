// API pública do módulo meetings. Outros módulos importam só daqui (ADR-0004).
export { prewarmPhysicalCores, readMachine } from './adapters/electron-machine';
export { DialogVoiceBackupFile } from './adapters/dialog-voice-backup-file';
export { FakeDiarizer } from './adapters/fake-diarizer';
export { FakeGraphicsCard } from './adapters/fake-graphics-card';
export { FakeTranscriber } from './adapters/fake-transcriber';
export { FsMeetingFiles } from './adapters/fs-meeting-files';
export { GitMeetingCommits } from './adapters/git-meeting-commits';
export { MemoryVoiceStore } from './adapters/memory-voice-store';
export { NoEchoCanceller } from './adapters/no-echo-canceller';
export { GpuDiarizer } from './adapters/gpu-diarizer';
export type { GpuState } from './adapters/gpu-run';
export { GpuTranscriber } from './adapters/gpu-transcriber';
export { ParakeetTranscriber } from './adapters/parakeet-transcriber';
export { ScryptVoiceVault } from './adapters/scrypt-voice-vault';
export { SherpaDiarizer } from './adapters/sherpa-diarizer';
export { SqliteVoiceStore } from './adapters/sqlite-voice-store';
export { WebRtcEchoCanceller } from './adapters/webrtc-echo-canceller';
export { WindowsGraphicsCard } from './adapters/windows-graphics-card';
export { WhisperTranscriber } from './adapters/whisper-transcriber';
export { planWork, type MachineInfo } from './domain/machine';
export { MEETINGS_FOLDER } from './domain/meeting';
export {
  quotableSegments,
  readTranscriptJson,
  transcriptFiles,
  transcriptMarkdown,
  type QuotableSegment,
  type TranscribeCheckpoint,
} from './domain/transcript';
export { registerMeetingsIpc } from './meetings.ipc';
export type { Diarizer, GraphicsCard, MeetingsDeps, TranscribeInput, Transcriber, VoiceBackupFile } from './ports';
export { meetingInProgress } from './usecases/meeting-in-progress';
export { readMeetingAudio } from './usecases/read-meeting-audio';
export { recoverRecordings } from './usecases/recover-recordings';
export { TRANSCRIBE_JOB, transcribeMeeting } from './usecases/transcribe-meeting';
