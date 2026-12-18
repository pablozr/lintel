// API pública do módulo meetings. Outros módulos importam só daqui (ADR-0004).
export { FakeTranscriber } from './adapters/fake-transcriber';
export { FsMeetingFiles } from './adapters/fs-meeting-files';
export { GitMeetingCommits } from './adapters/git-meeting-commits';
export { NoEchoCanceller } from './adapters/no-echo-canceller';
export { WebRtcEchoCanceller } from './adapters/webrtc-echo-canceller';
export { WhisperTranscriber } from './adapters/whisper-transcriber';
export type { TranscribeCheckpoint } from './domain/transcript';
export { registerMeetingsIpc } from './meetings.ipc';
export type { MeetingsDeps, TranscribeInput, Transcriber } from './ports';
export { readMeetingAudio } from './usecases/read-meeting-audio';
export { recoverRecordings } from './usecases/recover-recordings';
export { TRANSCRIBE_JOB, transcribeMeeting } from './usecases/transcribe-meeting';
