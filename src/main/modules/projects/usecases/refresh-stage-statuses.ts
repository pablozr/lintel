import { STAGES, type StageId, type StageInfo } from '../../../../shared/contracts';
import { stagePaths } from '../../../../shared/stage-paths';
import { earlierPaths, latestApprovals, stageStatus } from '../domain/approval';
import { initialStageStatuses, type Project } from '../domain/project';
import type { IndexedProject, ProjectsDeps, ProjectStore } from '../ports';

/**
 * Recalcula do git o estado das etapas: aprovada pela tag mais nova, desatualizada quando uma
 * etapa anterior mudou depois da versão aprovada (ADR-0005), esperando você quando há um documento
 * sem nenhuma aprovação. Grava no índice. `behind` diz quais das que esperam você ficaram para trás
 * de uma etapa anterior.
 */
export async function refreshStageStatuses(deps: Pick<ProjectsDeps, 'store' | 'index'>, project: Project): Promise<IndexedProject & { behind: ReadonlySet<StageId> }> {
  const previous = deps.index.get(project.id)?.stages ?? initialStageStatuses();
  const [tags, commit] = await Promise.all([deps.store.approvals(project.dir), deps.store.head(project.dir)]);
  const latest = latestApprovals(tags);
  const head = commit ?? undefined;
  const stages = { ...previous };
  const behind = new Set<StageId>();
  // As consultas só leem o git e não dependem uma da outra: em série, abrir o projeto somava um
  // processo do git atrás do outro.
  await Promise.all(
    STAGES.map(async (stage) => {
      const tag = latest.get(stage.id);
      if (!tag) {
        const review = await toReview(deps.store, project.dir, stage);
        stages[stage.id] = stageStatus(previous[stage.id], null, review);
        if (review && (await isBehind(deps.store, project.dir, stage, head))) behind.add(stage.id);
        return;
      }
      const [ownChanged, earlierChanged] = await Promise.all([
        deps.store.changedSince(project.dir, tag.commit, stagePaths(stage.id), head),
        deps.store.changedSince(project.dir, tag.commit, earlierPaths(stage.id), head),
      ]);
      stages[stage.id] = stageStatus(previous[stage.id], { ownChanged, earlierChanged });
      if (ownChanged && earlierChanged && (await isBehind(deps.store, project.dir, stage, head))) behind.add(stage.id);
    }),
  );
  // Só registra a pasta depois de conseguir abrir o Git e conferir todas as aprovações.
  return { ...deps.index.upsert(project, stages), behind };
}

/** Uma etapa anterior mudou depois da versão atual desta, aprovada ou não. */
async function isBehind(store: ProjectStore, dir: string, stage: StageInfo, head: string | undefined): Promise<boolean> {
  try {
    const [current] = await store.history(dir, stagePaths(stage.id));
    return !!current && (await store.changedSince(dir, current.hash, earlierPaths(stage.id), head));
  } catch (error) {
    // Só decide se a etapa seguinte se atualiza sozinha: não pode impedir de abrir o projeto.
    console.error(`Comparar a etapa com as anteriores: ${dir}`, error);
    return false;
  }
}

/**
 * Há documento com versão para aprovar. A Reunião não tem aprovação. Dos extras não se fala: as ADRs
 * ficam prontas antes das fases, e o AGENTS.md pode ser do usuário. Como em `approveStage`, o
 * primeiro commit só traz o .gitkeep: antes do segundo, o agente ainda está escrevendo.
 */
async function toReview(store: ProjectStore, dir: string, { id, folder }: StageInfo): Promise<boolean> {
  if (id === 'reunioes') return false;
  try {
    return (await store.hasDocument(dir, [folder])) && (await store.history(dir, [folder])).length > 1;
  } catch (error) {
    // Uma pasta ou um histórico ilegível não pode impedir de abrir o projeto.
    console.error(`Ler as versões da etapa: ${dir}`, error);
    return false;
  }
}
