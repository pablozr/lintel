import { codeChannels } from '../../../shared/contracts';
import { expectString, type IpcRegistry } from '../../platform/ipc';
import type { WorkflowDeps } from './ports';
import { acceptCodeConsent, approveState, getCodeLink, getCurrentState, linkCode, unlinkCode } from './usecases/code-link';
import { isProvider } from './usecases/save-workflow-settings';

export function registerCodeIpc(ipc: IpcRegistry, deps: WorkflowDeps): void {
  const project = (value: unknown) => expectString(value, 'projeto');
  ipc.handle(codeChannels.get, (_e, id) => getCodeLink(deps, project(id)));
  // A pasta vem sempre do seletor do sistema: o renderer não manda caminho.
  ipc.handle(codeChannels.link, (_e, id) => linkCode(deps, project(id)));
  ipc.handle(codeChannels.unlink, (_e, id) => unlinkCode(deps, project(id)));
  ipc.handle(codeChannels.acceptConsent, (_e, id, provider) => {
    if (!isProvider(provider)) throw new TypeError(`Provedor desconhecido: ${String(provider)}`);
    return acceptCodeConsent(deps, project(id), provider);
  });
  ipc.handle(codeChannels.state, (_e, id) => getCurrentState(deps, project(id)));
  ipc.handle(codeChannels.approve, (_e, id, by) => approveState(deps, project(id), expectString(by, 'quem aprovou')));
}
