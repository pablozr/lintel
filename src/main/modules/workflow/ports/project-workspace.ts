/** O git da pasta do projeto, do jeito que uma execução precisa (ADR-0008, ADR-0020). */
export interface ProjectWorkspace {
  /** Arquivos mudados desde o último commit (novos inclusive), relativos e com `/`. */
  changedFiles(dir: string): Promise<string[]>;
  /** Desfaz as mudanças nesses arquivos: volta os versionados e apaga os novos. */
  discard(dir: string, paths: readonly string[]): Promise<void>;
  /** Separa esses arquivos para o commit e devolve o diff deles. */
  stage(dir: string, paths: readonly string[]): Promise<string>;
  /** Commit do que foi separado. Devolve o hash, ou null se não havia nada. */
  commitStaged(dir: string, message: string): Promise<string | null>;
  /** Commit de tudo o que estiver pendente. Numa cópia, `forced` são os caminhos que entram mesmo ignorados pelo git. */
  commitAll(dir: string, message: string, forced?: readonly string[]): Promise<string | null>;
  /** Arquivos do disco, nesses caminhos, que o git não versiona porque o projeto manda ignorar. */
  ignoredFiles(dir: string, paths: readonly string[]): Promise<string[]>;
  /** Quais destes caminhos o git do projeto manda ignorar, existam ou não. */
  coveredByIgnore(dir: string, paths: readonly string[]): Promise<string[]>;
  /** Destas pastas, as que são link ou junção e cujos documentos o git ignora: o Lintel não entra nelas. */
  ignoredLinks(dir: string, folders: readonly string[]): Promise<string[]>;
  /** Arquivos versionados, nesses caminhos, cujas mudanças o git percebe. */
  watchedFiles(dir: string, paths: readonly string[]): Promise<string[]>;
  /** Devolve uma função que diz se o texto é o que o arquivo tinha no último commit. */
  sameAsCommitted(dir: string, paths: readonly string[]): Promise<(path: string, text: string) => boolean>;
  /** Avisa a pessoa, sem falhar, se o que está nesses caminhos fica fora do histórico porque o git o ignora. */
  noticeIgnored(dir: string, paths: readonly string[]): Promise<void>;
  /** O texto de um arquivo comum da pasta, ou null se não houver um nesse caminho. */
  readText(dir: string, path: string): Promise<string | null>;
  /** Arquivos versionados dentro das pastas dadas. */
  listFiles(dir: string, folders: readonly string[]): Promise<string[]>;
  /** Faz o git ignorar esses caminhos só nesta máquina, sem mexer no `.gitignore` do projeto. */
  ignoreLocally(dir: string, patterns: readonly string[]): Promise<void>;
}
