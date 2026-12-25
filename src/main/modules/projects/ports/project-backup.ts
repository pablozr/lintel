import type { TreeCopy } from '../domain/backup';

/** Copia pastas de projeto inteiras, com o áudio e o git, para outro disco e de volta (ADR-0031). */
export interface ProjectBackup {
  /**
   * Copia `from` para a pasta nova `to` e relê cada arquivo copiado para conferir o hash. Se algo
   * mudar em `from` durante a cópia, copia de novo o que mudou; se não parar de mudar, lança.
   */
  copyTree(from: string, to: string): Promise<TreeCopy>;
  /** O tamanho da pasta, em bytes. */
  size(dir: string): Promise<number>;
  /** Espaço livre, em bytes, no disco da pasta. */
  freeSpace(dir: string): Promise<number>;
  exists(path: string): Promise<boolean>;
  /** Cria a pasta se ela ainda não existe. */
  ensureDir(dir: string): Promise<void>;
  writeText(path: string, text: string): Promise<void>;
  /** O texto do arquivo, ou null se ele não existe. */
  readText(path: string): Promise<string | null>;
  /** Apaga uma pasta que a própria cópia criou e não terminou. */
  discard(dir: string): Promise<void>;
}
