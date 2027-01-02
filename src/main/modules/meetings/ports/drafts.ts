import type { LineDraft } from '../../../../shared/contracts';

/** Com a pasta do projeto: ela diz se a reunião foi apagada mesmo depois de o projeto sair da lista. */
export interface StoredDraft extends LineDraft {
  projectDir: string;
}

/** Síncrona de propósito: um `write` atrasado não pode terminar depois do `remove` e trazer o texto de volta. */
export interface DraftStore {
  list(): StoredDraft[];
  write(draft: StoredDraft): void;
  remove(id: string): void;
}

export interface DraftDeps {
  store: DraftStore;
  /** `null` se o projeto não está na lista do app. */
  projectDir(projectId: string): string | null;
  /** Só com certeza de que a pasta não existe: sem permissão ou ocupada, é `false`. */
  gone(dir: string): boolean;
  /** Os guardados pela tela que está aberta: são os que "Descartar e fechar" apaga. */
  open: Set<string>;
}
