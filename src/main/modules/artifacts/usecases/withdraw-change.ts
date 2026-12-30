import type { RequirementsChangeView } from '../../../../shared/contracts';
import { readRequirements, REQUIREMENTS_FILES } from '../domain/requirements';
import { withdrawItem } from '../domain/requirements-change';
import type { ArtifactsDeps } from '../ports';
import { inTurn } from './in-turn';
import { lastApproved, loadRequirementsChange } from './load-requirements-change';
import { refreshRequirements } from './refresh-requirements';

/** Tira um item da mudança: ele volta à versão aprovada, com um commit, e os outros ficam (ADR-0037). */
export function withdrawChange(deps: ArtifactsDeps, projectId: string, itemId: string): Promise<RequirementsChangeView> {
  return inTurn(projectId, async () => {
    const change = await loadRequirementsChange(deps, projectId);
    if (change.problem) throw new Error(change.problem);
    if (!change.items.some((i) => i.id === itemId)) throw new Error(`${itemId} não está mais na mudança.`);

    const { dir, versions } = await deps.stages.stage(projectId, 'requisitos');
    const approved = lastApproved(versions);
    const [current, base] = await Promise.all([
      deps.files.read(dir, REQUIREMENTS_FILES.source),
      approved ? deps.commits.read(dir, approved.hash, REQUIREMENTS_FILES.source) : null,
    ]);
    if (current === null || base === null) throw new Error('Não achei as duas versões dos requisitos.');

    const next = withdrawItem(current, base, itemId);
    // O yaml é a fonte: não grave por cima se a edição não puder ser lida de volta.
    const { error } = readRequirements(next);
    if (error) throw new Error(error);
    await deps.files.write(dir, REQUIREMENTS_FILES.source, next);
    try {
      await refreshRequirements(deps, dir);
      await deps.commits.commit(dir, [REQUIREMENTS_FILES.source, REQUIREMENTS_FILES.document], `requisitos: tira ${itemId} da mudança`);
    } catch (error) {
      // Sem documento em dia ou sem commit, o item continua na mudança: a pessoa tenta de novo.
      if (await revert(deps, dir, next, current)) throw error;
      const reason = error instanceof Error ? error.message : String(error);
      throw new Error(`${reason} ${REQUIREMENTS_FILES.source} ficou alterado, sem commit.`, { cause: error });
    }
    return loadRequirementsChange(deps, projectId);
  });
}

/** Desfaz só o que foi gravado aqui: se outro programa mudou o yaml depois, ele fica como está. */
async function revert(deps: ArtifactsDeps, dir: string, written: string, previous: string): Promise<boolean> {
  try {
    if ((await deps.files.read(dir, REQUIREMENTS_FILES.source)) !== written) return false;
    await deps.files.write(dir, REQUIREMENTS_FILES.source, previous);
  } catch {
    return false;
  }
  // O documento volta junto. Se não der, a próxima atualização o refaz do yaml.
  await refreshRequirements(deps, dir).catch(() => undefined);
  return true;
}
