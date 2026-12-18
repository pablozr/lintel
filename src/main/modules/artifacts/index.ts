// API pública do módulo artifacts. Outros módulos importam só daqui (ADR-0004).
export { FsArtifactFiles } from './adapters/fs-artifact-files';
export type { ArtifactFiles, ArtifactsDeps } from './ports';
export { refreshRequirements, type RequirementsRefresh } from './usecases/refresh-requirements';
