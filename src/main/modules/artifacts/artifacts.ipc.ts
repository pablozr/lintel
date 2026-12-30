import { artifactsChannels, type ConstitutionRule, type CoverageDecision, type DiagramFormat } from '../../../shared/contracts';
import { expectString, toStage, type IpcRegistry } from '../../platform/ipc';
import type { ArtifactsDeps } from './ports';
import { buildNextAgenda, loadAgenda, markAgendaItem } from './usecases/agenda';
import { decideCoverage } from './usecases/decide-coverage';
import { exportDiagram } from './usecases/export-diagram';
import { exportIssues } from './usecases/export-issues';
import { exportPdf } from './usecases/export-pdf';
import { exportPackage } from './usecases/export-package';
import { exportRequirementsChange } from './usecases/export-requirements-change';
import { listGlossaryTerms } from './usecases/list-glossary-terms';
import { loadArchitecture } from './usecases/load-architecture';
import { loadCoverage } from './usecases/load-coverage';
import { loadRequirementsChange } from './usecases/load-requirements-change';
import { loadRoadmap } from './usecases/load-roadmap';
import { planIssueExport, startIssueExport } from './usecases/plan-issue-export';
import { saveConstitution } from './usecases/save-constitution';
import { withdrawChange } from './usecases/withdraw-change';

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
  ipc.handle(artifactsChannels.coverage, async (_e, id) => loadCoverage(deps, (await deps.stages.stage(expectString(id, 'id'), 'requisitos')).dir));
  ipc.handle(artifactsChannels.decideCoverage, (_e, id, speeches, decision) =>
    decideCoverage(deps, expectString(id, 'id'), toSpeeches(speeches), toDecision(decision)),
  );
  ipc.handle(artifactsChannels.agenda, async (_e, id) => loadAgenda(deps, (await deps.stages.stage(expectString(id, 'id'), 'requisitos')).dir));
  ipc.handle(artifactsChannels.buildAgenda, (_e, id) => buildNextAgenda(deps, expectString(id, 'id')));
  ipc.handle(artifactsChannels.markAgendaItem, (_e, id, key, done) => {
    if (typeof done !== 'boolean') throw new TypeError('Marca inválida.');
    return markAgendaItem(deps, expectString(id, 'id'), expectString(key, 'item'), done);
  });
  ipc.handle(artifactsChannels.requirementsChange, (_e, id) => loadRequirementsChange(deps, expectString(id, 'id')));
  ipc.handle(artifactsChannels.exportRequirementsChange, (_e, id) => exportRequirementsChange(deps, expectString(id, 'id')));
  ipc.handle(artifactsChannels.withdrawChange, (_e, id, item) => withdrawChange(deps, expectString(id, 'id'), expectString(item, 'item')));
  ipc.handle(artifactsChannels.startIssueExport, (_e, id) => startIssueExport(deps, expectString(id, 'id')));
  ipc.handle(artifactsChannels.planIssueExport, (_e, id, repository) => planIssueExport(deps, expectString(id, 'id'), expectString(repository, 'repositório')));
  ipc.handle(artifactsChannels.exportIssues, (_e, id, repository, version) => {
    if (!Number.isInteger(version)) throw new TypeError('Versão inválida.');
    return exportIssues(deps, expectString(id, 'id'), expectString(repository, 'repositório'), version as number);
  });
}

function toSpeeches(value: unknown): { meeting: string; time: string }[] {
  if (!Array.isArray(value)) throw new TypeError('Falas inválidas.');
  return value.map((speech: { meeting?: unknown; time?: unknown } | null) => ({
    meeting: expectString(speech?.meeting, 'reunião'),
    time: expectString(speech?.time, 'tempo'),
  }));
}

function toDecision(value: unknown): CoverageDecision | null {
  if (value !== null && value !== 'criar' && value !== 'nao') throw new TypeError(`Decisão desconhecida: ${String(value)}`);
  return value;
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
