import type { StageId } from '../../../../shared/contracts';
import type { RedactionEntry } from '../domain/redaction';

/** O que ocultar num projeto e o que cada marcador esconde. O segundo nunca sai desta máquina (ADR-0033). */
export interface RedactionStore {
  /** Os nomes escolhidos, ou null se o projeto não oculta dados. */
  names(projectId: string): Promise<readonly string[] | null>;
  entries(projectId: string): RedactionEntry[];
  save(projectId: string, entries: readonly RedactionEntry[]): void;
}

/** A cópia da pasta do projeto em que os dados viraram marcadores: é a única que o agente vê. */
export interface RedactedCopy {
  /** A pasta da cópia. A mesma enquanto a lista não muda, para o provedor retomar a sessão. */
  dir(projectId: string, fingerprint: string, stage: StageId): string;
  exists(dir: string): Promise<boolean>;
  /**
   * Refaz a cópia a partir dos arquivos versionados e dos documentos da etapa (`scope`) que o git
   * ignora, e apaga as feitas com outra lista.
   * Devolve os que ficaram de fora por não serem texto.
   */
  refresh(projectDir: string, dir: string, mask: Mask, scope: readonly string[]): Promise<string[]>;
  /**
   * Leva os arquivos mudados da cópia para o projeto; o apagado na cópia é apagado lá. Todos são lidos
   * antes de o primeiro ser escrito: um que não dê para trazer não deixa o resto pela metade.
   */
  bringBack(files: readonly { from: string; to: string }[], unmask: (text: string) => string): Promise<void>;
}

export interface Mask {
  path(path: string): string;
  content(path: string, content: string): string;
}
