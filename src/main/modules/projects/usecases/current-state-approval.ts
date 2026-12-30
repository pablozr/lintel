import type { CurrentStateApproval } from '../../../../shared/contracts';
import { CURRENT_STATE_FOLDER } from '../../../../shared/current-state';
import { approvalMessage, normalizeApprover } from '../domain/approval';
import type { ProjectsDeps } from '../ports';

const paths = [CURRENT_STATE_FOLDER];

/**
 * O portão do estado atual (ADR-0049): tag `atual-aprovado-vN`, como a das etapas (ADR-0011), sem
 * entrar no fluxo delas.
 */
export async function currentStateApproval(deps: Pick<ProjectsDeps, 'store'>, dir: string): Promise<CurrentStateApproval | null> {
  const latest = await latestTag(deps, dir);
  if (!latest) return null;
  const changed = (await deps.store.changedSince(dir, latest.commit, paths)) || (await deps.store.hasPending(dir, paths));
  return { version: latest.version, by: latest.by, date: latest.date, upToDate: !changed };
}

export async function approveCurrentState(deps: Pick<ProjectsDeps, 'store'>, dir: string, by: string): Promise<void> {
  const approver = normalizeApprover(by);
  // O que foi editado à mão vira versão antes, para a tag marcar o que a pessoa está vendo.
  if (await deps.store.hasPending(dir, paths))
    await deps.store.commitPending(dir, paths, 'Atualiza o estado atual (edições manuais)');
  if (!(await deps.store.history(dir, paths)).length) throw new Error('O estado atual ainda não foi gerado.');
  const latest = await latestTag(deps, dir);
  if (latest && !(await deps.store.changedSince(dir, latest.commit, paths)))
    throw new Error(`Esta versão já está aprovada (v${latest.version}). Para aprovar de novo, atualize o estado atual antes.`);
  await deps.store.approve(dir, paths, `${CURRENT_STATE_FOLDER}-aprovado-v${(latest?.version ?? 0) + 1}`, approvalMessage(approver));
}

async function latestTag(deps: Pick<ProjectsDeps, 'store'>, dir: string) {
  const tags = await deps.store.stateApprovals(dir);
  return tags.sort((a, b) => b.version - a.version)[0];
}
