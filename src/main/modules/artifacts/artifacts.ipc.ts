import { artifactsChannels, STAGES, type StageId } from '../../../shared/contracts';
import { expectString, type IpcRegistry } from '../../platform/ipc';
import type { ArtifactsDeps } from './ports';
import { exportPdf } from './usecases/export-pdf';

export function registerArtifactsIpc(ipc: IpcRegistry, deps: ArtifactsDeps): void {
  ipc.handle(artifactsChannels.exportPdf, (_e, id, stage, path) =>
    exportPdf(deps, expectString(id, 'id'), toStage(stage), expectString(path, 'documento')),
  );
}

function toStage(value: unknown): StageId {
  const stage = STAGES.find((s) => s.id === value);
  if (!stage) throw new TypeError(`Etapa desconhecida: ${String(value)}`);
  return stage.id;
}
