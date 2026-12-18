// API pública do módulo meetings. Outros módulos importam só daqui (ADR-0004).
export { FakeTranscriber } from './adapters/fake-transcriber';
export { FsMeetingFiles } from './adapters/fs-meeting-files';
export { GitMeetingCommits } from './adapters/git-meeting-commits';
export { WhisperTranscriber } from './adapters/whisper-transcriber';
export type { TranscribeCheckpoint } from './domain/transcript';
export { registerMeetingsIpc } from './meetings.ipc';
export type { MeetingsDeps, TranscribeInput, Transcriber } from './ports';
export { recoverRecordings } from './usecases/recover-recordings';
export { TRANSCRIBE_JOB, transcribeMeeting } from './usecases/transcribe-meeting';
