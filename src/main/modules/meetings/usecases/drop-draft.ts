import type { DraftDeps } from '../ports/drafts';

/** A pessoa salvou, cancelou ou descartou: o texto sai do disco. */
export function dropDraft(deps: DraftDeps, id: string): void {
  deps.store.remove(id);
  deps.open.delete(id);
}
