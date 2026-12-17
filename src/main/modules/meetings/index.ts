// API pública do módulo meetings. Outros módulos importam só daqui (ADR-0004).
export { FsMeetingFiles } from './adapters/fs-meeting-files';
export { GitMeetingCommits } from './adapters/git-meeting-commits';
export { registerMeetingsIpc } from './meetings.ipc';
export type { MeetingsDeps } from './ports';
export { recoverRecordings } from './usecases/recover-recordings';
