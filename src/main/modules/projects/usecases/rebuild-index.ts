import type { ProjectsDeps } from '../ports';
import { refreshStageStatuses } from './refresh-stage-statuses';

/**
 * Varre as pastas-raiz conhecidas e põe no índice todo projeto achado.
 * É o que recupera a lista quando o SQLite some (ADR-0008). Devolve quantos achou.
 */
export async function rebuildIndex(deps: ProjectsDeps): Promise<number> {
  const roots = [...new Set([deps.roots.defaultRoot(), ...deps.roots.known()])];
  let found = 0;
  for (const root of roots) {
    for (const dir of await deps.store.findProjects(root)) {
      const meta = await deps.store.read(dir);
      // Sem o histórico inteiro não entra: o estado das etapas não seria o do projeto.
      // Uma pasta que o git se recusa a ler (de outro dono, por exemplo) também não impede o app de abrir.
      if (!meta || !(await deps.store.hasFullHistory(dir).catch(() => false))) continue;
      try {
        await refreshStageStatuses(deps, { ...meta, dir });
        found++;
      } catch (error) {
        // Um projeto estragado fica de fora; os outros voltam para a lista.
        console.error(`Reconstruir o índice: ${dir}`, error);
      }
    }
  }
  return found;
}
