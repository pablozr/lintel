// API pública do módulo artifacts. Outros módulos importam só daqui (ADR-0004).
export { DialogPdfTarget, ElectronPdfPrinter } from './adapters/electron-pdf';
export { FsArtifactFiles } from './adapters/fs-artifact-files';
export { registerArtifactsIpc } from './artifacts.ipc';
export type { ArtifactFiles, ArtifactsDeps, PdfTarget, StageSource } from './ports';
export { refreshRequirements, type RequirementsRefresh } from './usecases/refresh-requirements';
