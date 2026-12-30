// API pública do módulo projects. Outros módulos importam só daqui (ADR-0004).
export { FsProjectBackup } from './adapters/fs-project-backup';
export { GitProjectStore } from './adapters/git-project-store';
export { SqliteProjectIndex } from './adapters/sqlite-project-index';
export type { ProjectsDeps, ProjectRoots } from './ports';
export { registerProjectsIpc } from './projects.ipc';
export { approveCurrentState, currentStateApproval } from './usecases/current-state-approval';
export { createProject } from './usecases/create-project';
export { listProjects } from './usecases/list-projects';
export { getRedaction } from './usecases/get-redaction';
export { loadProject } from './usecases/open-project';
export { stageHistory } from './usecases/list-stage-history';
export { rebuildIndex } from './usecases/rebuild-index';
export { parseProjectMeta, type ProjectMeta } from './domain/project';
