import { projectsChannels, STAGES, type CreateProjectInput, type StageId } from '../../../shared/contracts';
import { expectString, type IpcRegistry } from '../../platform/ipc';
import type { ProjectsDeps } from './ports';
import { approveStage } from './usecases/approve-stage';
import { archiveProject } from './usecases/archive-project';
import { backUpProject } from './usecases/back-up-project';
import { createProject } from './usecases/create-project';
import { diffStageVersion } from './usecases/diff-stage-version';
import { listProjects } from './usecases/list-projects';
import { listStageDocuments } from './usecases/list-stage-documents';
import { listStageHistory } from './usecases/list-stage-history';
import { openProject } from './usecases/open-project';
import { renameProject } from './usecases/rename-project';
import { restoreBackup } from './usecases/restore-backup';
import { restoreStageVersion } from './usecases/restore-stage-version';
import { setAudioRetention } from './usecases/set-audio-retention';
import { getRedaction } from './usecases/get-redaction';
import { setRedaction } from './usecases/set-redaction';
import { getVocabulary } from './usecases/get-vocabulary';
import { setVocabulary } from './usecases/set-vocabulary';

export function registerProjectsIpc(ipc: IpcRegistry, deps: ProjectsDeps): void {
  ipc.handle(projectsChannels.list, () => listProjects(deps));
  ipc.handle(projectsChannels.create, (_e, input) => createProject(deps, toCreateInput(input)));
  ipc.handle(projectsChannels.open, (_e, id) => openProject(deps, expectString(id, 'id')));
  ipc.handle(projectsChannels.rename, (_e, id, name) =>
    renameProject(deps, expectString(id, 'id'), expectString(name, 'nome')),
  );
  ipc.handle(projectsChannels.archive, (_e, id) => archiveProject(deps, expectString(id, 'id')));
  ipc.handle(projectsChannels.history, (_e, id, stage) =>
    listStageHistory(deps, expectString(id, 'id'), toStage(stage)),
  );
  ipc.handle(projectsChannels.documents, (_e, id, stage) =>
    listStageDocuments(deps, expectString(id, 'id'), toStage(stage)),
  );
  ipc.handle(projectsChannels.approve, (_e, id, stage, by) =>
    approveStage(deps, expectString(id, 'id'), toStage(stage), expectString(by, 'quem aprovou')),
  );
  ipc.handle(projectsChannels.diff, (_e, id, stage, hash) =>
    diffStageVersion(deps, expectString(id, 'id'), toStage(stage), expectString(hash, 'versão')),
  );
  ipc.handle(projectsChannels.restore, (_e, id, stage, hash) =>
    restoreStageVersion(deps, expectString(id, 'id'), toStage(stage), expectString(hash, 'versão')),
  );
  ipc.handle(projectsChannels.backUp, (_e, id, dir) => backUpProject(deps, expectString(id, 'id'), expectString(dir, 'pasta')));
  ipc.handle(projectsChannels.restoreBackup, (_e, dir) => restoreBackup(deps, expectString(dir, 'pasta')));
  ipc.handle(projectsChannels.setAudioRetention, (_e, id, days) => {
    if (days !== null && typeof days !== 'number') throw new TypeError('Prazo do áudio inválido.');
    return setAudioRetention(deps, expectString(id, 'id'), days);
  });
  ipc.handle(projectsChannels.redaction, (_e, id) => getRedaction(deps, expectString(id, 'id')));
  ipc.handle(projectsChannels.setRedaction, (_e, id, names) => {
    if (names !== null && !Array.isArray(names)) throw new TypeError('Lista de nomes inválida.');
    return setRedaction(deps, expectString(id, 'id'), names && names.map((name) => expectString(name, 'nome')));
  });
  ipc.handle(projectsChannels.vocabulary, (_e, id) => getVocabulary(deps, expectString(id, 'id')));
  ipc.handle(projectsChannels.setVocabulary, (_e, id, terms) => {
    if (!Array.isArray(terms)) throw new TypeError('Vocabulário inválido.');
    return setVocabulary(deps, expectString(id, 'id'), terms.map((term) => expectString(term, 'termo')));
  });
}

function toCreateInput(value: unknown): CreateProjectInput {
  const { name, root, dir } = (value ?? {}) as Record<string, unknown>;
  return {
    ...(name === undefined ? {} : { name: expectString(name, 'nome') }),
    ...(root === undefined ? {} : { root: expectString(root, 'pasta') }),
    ...(dir === undefined ? {} : { dir: expectString(dir, 'pasta do projeto') }),
  };
}

function toStage(value: unknown): StageId {
  const stage = STAGES.find((s) => s.id === value);
  if (!stage) throw new TypeError(`Etapa desconhecida: ${String(value)}`);
  return stage.id;
}
