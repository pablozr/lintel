import { ADR_FOLDER, GENERATED } from '../domain/adrs';
import { ROADMAP_FILES, ROADMAP_FOLDER } from '../domain/roadmap';
import type { ArtifactsDeps } from '../ports';
import { inspectRoadmap, roadmapDocuments } from './load-roadmap';
import type { RequirementsRefresh } from './refresh-requirements';

export interface StageRefresh extends RequirementsRefresh {
  /** A skill que precisa rodar em seguida, com o que a checagem achou no arquivo dela. */
  next: { skill: string; problems: string[] } | null;
}

/**
 * Depois de uma execução na etapa de roadmap: gera as ADRs, as fases e o AGENTS.md dos dois yamls,
 * apaga o que o app tinha gerado e não existe mais, e devolve a cada skill os problemas dela. Com as
 * ADRs em ordem, o roadmap que falta ou que ficou para trás é a próxima skill.
 */
export async function refreshRoadmap(deps: Pick<ArtifactsDeps, 'files'>, dir: string, skill: string): Promise<StageRefresh> {
  const { files } = deps;
  const found = await inspectRoadmap(deps, dir);
  const documents = roadmapDocuments(found);
  if (found.ownAgents) documents.delete(ROADMAP_FILES.agents);
  const written: string[] = [];
  for (const [path, text] of documents) {
    if ((await files.read(dir, path)) === text) continue;
    await files.write(dir, path, text);
    written.push(path);
  }
  // Só as pastas do que pôde ser lido: um yaml quebrado não apaga os documentos da versão anterior.
  for (const folder of [...(found.adrs ? [ADR_FOLDER] : []), ...(found.roadmap ? [ROADMAP_FOLDER] : [])]) {
    for (const name of await files.list(dir, folder)) {
      const path = `${folder}/${name}`;
      if (!name.endsWith('.md') || documents.has(path) || !(await files.read(dir, path))?.includes(GENERATED)) continue;
      await files.remove(dir, path);
      written.push(path);
    }
  }
  const ready = skill === 'adr' && found.adrs && !found.adrProblems.length;
  return {
    written,
    problems: skill === 'adr' ? found.adrProblems : skill === 'roadmap' ? found.roadmapProblems : [...found.adrProblems, ...found.roadmapProblems],
    reviewFindings: null,
    next: ready && (!found.hasRoadmap || found.roadmapProblems.length) ? { skill: 'roadmap', problems: found.roadmapProblems } : null,
  };
}
