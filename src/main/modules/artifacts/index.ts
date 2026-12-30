// API pública do módulo artifacts. Outros módulos importam só daqui (ADR-0004).
export { DialogImagePicker } from './adapters/dialog-image-picker';
export { DialogPdfTarget, ElectronPdfPrinter } from './adapters/electron-pdf';
export { FsArtifactFiles } from './adapters/fs-artifact-files';
export { GhIssues } from './adapters/gh-issues';
export { GitArtifactCommits } from './adapters/git-artifact-commits';
export { zip } from './adapters/zip';
export { registerArtifactsIpc } from './artifacts.ipc';
export type { ArtifactFiles, ArtifactsDeps, ImagePicker, IssueTracker, PdfTarget, StageSource } from './ports';
export { loadArchitecture } from './usecases/load-architecture';
export { loadCoverage } from './usecases/load-coverage';
export { loadRequirementsChange } from './usecases/load-requirements-change';
export { loadRoadmap } from './usecases/load-roadmap';
export { refreshRequirements, type RequirementsRefresh } from './usecases/refresh-requirements';
export { refreshStage } from './usecases/refresh-stage';
