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
   * Devolve os `to` que ficaram como estavam.
   */
  bringBack(projectDir: string, files: readonly BroughtFile[], unmask: (text: string) => string): Promise<NotBrought>;
  /**
   * Tira da cópia os links e as junções, sem tocar no que eles apontam, e o git de repositórios dentro
   * dela. Sem isto, ler ou apagar na cópia sairia dela. Devolve os links tirados, relativos e com `/`.
   */
  cutLinks(dir: string): Promise<string[]>;
}

/** Os destinos que não foram tocados: pelo `unchanged`, ou porque o caminho passa por um link (`stopAtLink`). */
export interface NotBrought {
  kept: string[];
  linked: string[];
}

export interface BroughtFile {
  /** Caminho completo, na cópia. */
  from: string;
  /** Relativo à pasta do projeto, com `/`. */
  to: string;
  /**
   * Para o destino sem versão no git: se já há algo nele, só é trocado se isto aceitar o texto de agora
   * (null: não é texto). É perguntado logo antes de gravar cada um.
   */
  unchanged?(now: string | null): boolean;
  /** Não gravar nem apagar através de um link ou de uma junção do projeto. Conferido junto com o `unchanged`. */
  stopAtLink?: boolean;
}

export interface Mask {
  path(path: string): string;
  content(path: string, content: string): string;
}
