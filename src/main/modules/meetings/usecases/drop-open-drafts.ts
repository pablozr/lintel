import type { DraftDeps } from '../ports/drafts';
import { dropDraft } from './drop-draft';

/** "Descartar e fechar": só o que a tela estava editando. Os de outra vez, que ela ainda não viu, ficam. */
export function dropOpenDrafts(deps: DraftDeps): void {
  for (const id of [...deps.open]) {
    try {
      dropDraft(deps, id);
    } catch (error) {
      // O app está fechando: um arquivo preso não pode virar caixa de erro.
      console.error('Apagar o rascunho da fala:', (error as NodeJS.ErrnoException).code);
    }
  }
}
