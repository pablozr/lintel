import { join } from 'node:path';
import type { LineDraft } from '../../../../shared/contracts';
import { MEETINGS_FOLDER } from '../domain/meeting';
import type { DraftDeps } from '../ports/drafts';

/** Guarda o que está sendo digitado numa fala. De reunião apagada, nada é guardado. */
export function keepDraft(deps: DraftDeps, draft: LineDraft): void {
  const projectDir = deps.projectDir(draft.projectId);
  if (projectDir === null || deps.gone(join(projectDir, MEETINGS_FOLDER, draft.meetingId))) return deps.store.remove(draft.id);
  deps.open.add(draft.id);
  deps.store.write({ ...draft, projectDir });
}
