/** Hash completo de um commit (SHA-1 ou SHA-256). HEAD, branch e hash curto podem mudar de commit. */
const FULL_HASH = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/;

/**
 * Guarda respostas do git que dependem só de commits. O conteúdo de um commit não muda, então a
 * resposta vale para sempre, e chamadas iguais ao mesmo tempo dividem uma consulta. O que depende da
 * pasta, das tags ou do HEAD não entra aqui.
 */
export class CommitMemo<T> {
  private readonly entries = new Map<string, Promise<T>>();

  constructor(private readonly limit = 100) {}

  /** `commits` são os hashes de que a resposta depende; `rest`, o que mais a distingue. */
  get(commits: readonly string[], rest: readonly string[], load: () => Promise<T>): Promise<T> {
    if (!commits.every((commit) => FULL_HASH.test(commit))) return load();
    const key = JSON.stringify([commits, rest]);
    const known = this.entries.get(key);
    if (known) return known;
    const loading = load();
    this.entries.set(key, loading);
    loading.catch(() => this.entries.get(key) === loading && this.entries.delete(key));
    if (this.entries.size > this.limit) this.entries.delete(this.entries.keys().next().value!);
    return loading;
  }
}
