import { artifactsChannels, STAGES, type ConstitutionRule, type DiagramFormat, type StageId } from '../../../shared/contracts';
import { expectString, type IpcRegistry } from '../../platform/ipc';
import type { ArtifactsDeps } from './ports';
import { exportDiagram } from './usecases/export-diagram';
import { exportPdf } from './usecases/export-pdf';
import { exportPackage } from './usecases/export-package';
import { listGlossaryTerms } from './usecases/list-glossary-terms';
import { loadArchitecture } from './usecases/load-architecture';
import { loadRoadmap } from './usecases/load-roadmap';
import { saveConstitution } from './usecases/save-constitution';

export function registerArtifactsIpc(ipc: IpcRegistry, deps: ArtifactsDeps): void {
  ipc.handle(artifactsChannels.exportPdf, (_e, id, stage, path) =>
    exportPdf(deps, expectString(id, 'id'), toStage(stage), expectString(path, 'documento')),
  );
  ipc.handle(artifactsChannels.architecture, async (_e, id) =>
    loadArchitecture(deps, (await deps.stages.stage(expectString(id, 'id'), 'arquitetura')).dir),
  );
  ipc.handle(artifactsChannels.saveConstitution, (_e, id, rules) => saveConstitution(deps, expectString(id, 'id'), toRules(rules)));
  ipc.handle(artifactsChannels.exportDiagram, (_e, id, format, data) => {
    if (typeof data !== 'string' && !(data instanceof Uint8Array)) throw new TypeError('Diagrama inválido.');
    return exportDiagram(deps, expectString(id, 'id'), toFormat(format), data);
  });
  ipc.handle(artifactsChannels.roadmap, async (_e, id) => loadRoadmap(deps, (await deps.stages.stage(expectString(id, 'id'), 'roadmap')).dir));
  ipc.handle(artifactsChannels.exportPackage, (_e, id, png) => {
    if (!(png instanceof Uint8Array)) throw new TypeError('Diagrama inválido.');
    return exportPackage(deps, expectString(id, 'id'), png);
  });
  ipc.handle(artifactsChannels.glossaryTerms, (_e, id) => listGlossaryTerms(deps, expectString(id, 'id')));
}

function toRules(value: unknown): ConstitutionRule[] {
  if (!Array.isArray(value)) throw new TypeError('Regras inválidas.');
  return value.map((rule: Partial<Record<keyof ConstitutionRule, unknown>> | null) => ({
    id: typeof rule?.id === 'string' ? rule.id : '',
    text: expectString(rule?.text, 'regra'),
    forbids: Array.isArray(rule?.forbids) ? rule.forbids.map((term) => expectString(term, 'termo')) : [],
  }));
}

function toFormat(value: unknown): DiagramFormat {
  if (value !== 'svg' && value !== 'png' && value !== 'pdf') throw new TypeError(`Formato desconhecido: ${String(value)}`);
  return value;
}

function toStage(value: unknown): StageId {
  const stage = STAGES.find((s) => s.id === value);
  if (!stage) throw new TypeError(`Etapa desconhecida: ${String(value)}`);
  return stage.id;
}
