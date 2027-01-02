import { dirname, join } from 'node:path';
import type { LineDraft } from '../../../../shared/contracts';
import { MEETINGS_FOLDER } from '../domain/meeting';
import type { DraftDeps } from '../ports/drafts';

/** Os rascunhos que ainda têm reunião. O app não apaga reunião nem projeto: some a pasta, e o rascunho some aqui. */
export function listDrafts(deps: DraftDeps): LineDraft[] {
  const drafts: LineDraft[] = [];
  for (const { projectDir, ...draft } of deps.store.list()) {
    const dir = deps.projectDir(draft.projectId) ?? projectDir;
    if (!deps.gone(join(dir, MEETINGS_FOLDER, draft.meetingId))) drafts.push(draft);
    // Sem nem a pasta de cima, o disco do projeto é que não está aqui: o rascunho espera por ele.
    else if (!deps.gone(dir) || !deps.gone(dirname(dir))) deps.store.remove(draft.id);
  }
  return drafts;
}
