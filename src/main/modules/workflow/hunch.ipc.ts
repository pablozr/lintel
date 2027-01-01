import { hunchChannels } from '../../../shared/contracts';
import { expectString, type IpcRegistry } from '../../platform/ipc';
import type { WorkflowDeps } from './ports';
import { answerHunch } from './usecases/answer-hunch';
import { askHunches } from './usecases/ask-hunches';
import { clearHunches } from './usecases/clear-hunches';
import { skipHunches } from './usecases/skip-hunches';

/** O palpite privado (ADR-0054). */
export function registerHunchIpc(ipc: IpcRegistry, deps: WorkflowDeps): void {
  const { enabled, store } = deps.hunches;
  ipc.handle(hunchChannels.ask, (_e, projectId) => askHunches(deps, expectString(projectId, 'projeto')));
  ipc.handle(hunchChannels.answer, (_e, runId, question, choice) =>
    answerHunch(deps, expectString(runId, 'execução'), expectString(question, 'pergunta'), choice === null ? null : expectString(choice, 'opção')),
  );
  ipc.handle(hunchChannels.skip, (_e, runId) => skipHunches(deps, expectString(runId, 'execução')));
  ipc.handle(hunchChannels.mute, (_e, projectId) => store.mute(expectString(projectId, 'projeto')));
  ipc.handle(hunchChannels.clear, () => clearHunches(deps));
  ipc.handle(hunchChannels.answered, (_e, projectId) => {
    const id = expectString(projectId, 'projeto');
    return enabled() ? store.answered(id) : [];
  });
}
