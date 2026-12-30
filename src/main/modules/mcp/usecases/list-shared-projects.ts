import type { AccessSession } from '../ports';
import { openSharedProject } from './open-shared-project';

export async function listSharedProjects(session: AccessSession) {
  const projects: { id: string; nome: string; arquivado: boolean }[] = [];
  let failed = false;
  for (const id of new Set(session.shared())) {
    if (session.projectDir(id) === null) continue;
    try {
      const { name, archived } = await openSharedProject(session, id);
      projects.push({ id, nome: name, arquivado: archived });
    } catch {
      failed = true;
    }
  }
  return { projetos: projects, avisos: failed ? ['Há um projeto liberado que não pôde ser lido. Abra o Lintel e confira.'] : [] };
}
