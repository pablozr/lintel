import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { simpleGit, type SimpleGit } from 'simple-git';
import { HookRefusal } from '../errors';
import { refreshPath } from '../path';

export interface CommitInfo {
  hash: string;
  date: string;
  message: string;
}

/** Identidade usada quando o usuário não configurou `user.name` e `user.email` no git. */
const fallbackIdentity = { name: 'Lintel', email: 'lintel@localhost' };

/** O hash da árvore vazia do git, base do diff da primeira versão. */
const EMPTY_TREE = {
  sha1: '4b825dc642cb6eb9a060e54bf8d69288fbee4904',
  sha256: '6ef19b41225c5369f1c104d45d8d85efa9b057b53b14b4b9b939dd74decc5321',
};

/** O hash do arquivo vazio, em SHA-1 e SHA-256. */
const EMPTY_BLOBS = [' e69de29bb2d1d6434b8b29ae775ad8c2e48c5391 ', ' 473a0f4c3be8a93681a267e3b1e9a7dcda1185436fe141f7749120a303721813 '];

/**
 * O `git status` regrava o índice para adiantar o próximo, e nessa hora o `git add` de quem usa o
 * repositório falha com `index.lock: File exists`. Com a opção, ele só lê.
 */
const STATUS = ['--no-optional-locks', 'status', '--porcelain=v1', '--untracked-files=all'];

/** Caracteres de caminhos por chamada: a linha de comando do Windows para em 32.767. */
const PATHS_PER_CALL = 8_000;

function inBatches(paths: readonly string[]): string[][] {
  const batches: string[][] = [];
  let size = PATHS_PER_CALL;
  for (const path of paths) {
    if (size + path.length > PATHS_PER_CALL) {
      batches.push([]);
      size = 0;
    }
    batches.at(-1)!.push(path);
    size += path.length + 3;
  }
  return batches;
}

/** Roda o git com a lista na entrada, cada item terminado em NUL. */
function runWithInput(args: string[], items: readonly string[], options: { cwd: string; env?: NodeJS.ProcessEnv }): Promise<void> {
  return new Promise((done, fail) => {
    const child = execFile('git', args, { ...options, windowsHide: true }, (error) => (error ? fail(error) : done()));
    // Se o git sai antes de ler tudo, o erro que conta é o dele.
    child.stdin!.on('error', () => undefined).end(items.map((item) => `${item}\0`).join(''));
  });
}

/** O git do sistema (ADR-0008). Cada instância trabalha numa pasta de projeto. */
export class GitRepo {
  private readonly git: SimpleGit;

  constructor(readonly dir: string) {
    this.git = simpleGit({ baseDir: dir });
  }

  /** `git init` com a branch `main` e identidade local se a global não existir, ou sempre com `anonymous`. */
  async init({ anonymous = false } = {}): Promise<void> {
    await this.git.init(['--initial-branch=main']);
    if (anonymous) {
      await this.git.addConfig('user.name', fallbackIdentity.name);
      await this.git.addConfig('user.email', fallbackIdentity.email);
    } else await this.ensureIdentity();
  }

  /** Um clone chega sem a identidade local do `init`: sem isto, numa máquina sem a global, nada seria gravado. */
  private async ensureIdentity(): Promise<void> {
    // Campo a campo: quem só configurou o nome continua com ele.
    for (const [key, value] of [['user.name', fallbackIdentity.name], ['user.email', fallbackIdentity.email]] as const)
      if (!(await this.git.getConfig(key)).value) await this.git.addConfig(key, value);
  }

  /** Se a pasta é a raiz de um repositório com commits e ele não é raso (`git clone --depth`). */
  async hasFullHistory(): Promise<boolean> {
    if (!(await this.git.checkIsRepo())) return false;
    // Dentro do repositório de outra pessoa, o `add -A` do Lintel levaria os arquivos dela no commit.
    if ((await this.git.raw(['rev-parse', '--show-cdup'])).trim()) return false;
    // Tags ou outras branches não bastam: o HEAD precisa ter commit. Sem ele, o git sai com erro e calado.
    if (!(await this.git.raw(['rev-parse', '--verify', '-q', 'HEAD']).catch(() => '')).trim()) return false;
    return (await this.git.raw(['rev-parse', '--is-shallow-repository'])).trim() === 'false';
  }

  /** Adiciona tudo e faz o commit. Não faz nada se não houver mudança. */
  async commitAll(message: string): Promise<string | null> {
    await this.git.add(['-A']);
    const status = await this.git.status();
    if (status.isClean()) return null;
    await this.ensureIdentity();
    const result = await this.git.commit(message);
    return result.commit || null;
  }

  /** Tag anotada, usada para marcar uma aprovação (ADR-0008). Sem `ref`, marca o HEAD. */
  async tag(name: string, message: string, ref?: string): Promise<void> {
    await this.ensureIdentity();
    if (ref) await this.git.raw(['tag', '-a', name, '-m', message, ref]);
    else await this.git.addAnnotatedTag(name, message);
  }

  /** Tags anotadas que casam com o padrão, com o commit marcado, a data e a mensagem. */
  async annotatedTags(pattern: string): Promise<TagInfo[]> {
    const out = await this.git.raw([
      'for-each-ref',
      '--format=%(refname:short)%1f%(*objectname)%1f%(taggerdate:iso-strict)%1f%(contents)%1e',
      `refs/tags/${pattern}`,
    ]);
    return out
      .split('\x1e')
      .map((record) => record.replace(/^\n/, '').split('\x1f'))
      .filter((fields): fields is [string, string, string, string] => fields.length === 4 && !!fields[1])
      .map(([name, commit, date, message]) => ({ name, commit, date, message }));
  }

  /** O hash do HEAD, ou null se ainda não há commit. */
  async head(): Promise<string | null> {
    return (await this.git.raw(['rev-parse', '--verify', '-q', 'HEAD']).catch(() => '')).trim() || null;
  }

  /** Quantos commits depois de `hash`, até `to`, mexeram nos caminhos. */
  async commitsSince(hash: string, paths: readonly string[], to = 'HEAD'): Promise<number> {
    const out = await this.git.raw(['rev-list', '--count', `${hash}..${to}`, '--', ...paths]);
    return Number(out.trim()) || 0;
  }

  /** O último commit que mexeu nos caminhos, ou null se nenhum mexeu. */
  async lastCommit(...paths: string[]): Promise<string | null> {
    return (await this.git.raw(['log', '-1', '--format=%H', '--', ...paths])).trim() || null;
  }

  async tags(): Promise<string[]> {
    return (await this.git.tags()).all;
  }

  /** Commits que mexeram nos caminhos (sem nenhum, todos), do mais novo para o mais antigo. */
  async log(...paths: string[]): Promise<CommitInfo[]> {
    const out = await this.git.raw(['log', '--format=%H%x1f%aI%x1f%s', '--', ...paths]);
    return out
      .split('\n')
      .map((line) => line.split('\x1f'))
      .filter((fields): fields is [string, string, string] => fields.length === 3)
      .map(([hash, date, message]) => ({ hash, date, message }));
  }

  /** O texto do arquivo no commit, ou null se ele não existia lá. */
  async fileAt(hash: string, path: string): Promise<string | null> {
    // Juntos, e não um atrás do outro. O erro do `show` só conta se o arquivo existia.
    const text = this.git.raw(['show', `${hash}:./${path}`]);
    text.catch(() => undefined);
    return (await this.git.raw(['ls-tree', '--name-only', hash, '--', path])).trim() ? text : null;
  }

  /** Põe o caminho como estava no commit, inclusive apagando o que foi criado depois. */
  async restorePath(hash: string, path: string): Promise<void> {
    // O `restore` recusa um caminho que não existia no commit: voltar para lá é apagá-lo.
    if (!(await this.git.raw(['ls-tree', '--name-only', hash, '--', path])).trim()) {
      await this.git.raw(['rm', '-r', '-q', '--ignore-unmatch', '--', path]);
      return;
    }
    await this.git.raw(['restore', `--source=${hash}`, '--staged', '--worktree', '--', path]);
  }

  async hasChanges(paths: readonly string[]): Promise<boolean> {
    const specs = paths.map((path) => `:(icase,literal)${path}`);
    return Boolean(await this.git.raw([...STATUS, '--', ...specs]));
  }

  /** Arquivos mudados desde o HEAD, um a um (pastas novas viram os arquivos delas). */
  async changes(): Promise<FileChange[]> {
    const out = await this.git.raw([...STATUS, '-z']);
    const entries = out.split('\0');
    const changes: FileChange[] = [];
    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i];
      if (!entry) continue;
      const code = entry.slice(0, 2);
      changes.push({ path: entry.slice(3), untracked: code === '??' });
      // Renomeado ou copiado: a entrada seguinte é o caminho de origem, que também mudou.
      if (code[0] === 'R' || code[0] === 'C') {
        const from = entries[++i];
        if (from) changes.push({ path: from, untracked: false });
      }
    }
    return changes;
  }

  /** Desfaz as mudanças nesses caminhos: os versionados voltam ao HEAD e os novos são apagados. */
  async discard(paths: readonly string[]): Promise<void> {
    const wanted = new Set(paths);
    const changes = (await this.changes()).filter((change) => wanted.has(change.path));
    const untracked = changes.filter((c) => c.untracked).map((c) => c.path);
    const tracked = changes.filter((c) => !c.untracked).map((c) => c.path);
    if (tracked.length) await this.git.raw(['restore', '--source=HEAD', '--staged', '--worktree', '--', ...tracked]);
    if (untracked.length) await this.git.raw(['clean', '-f', '-q', '--', ...untracked]);
  }

  /** Separa os caminhos para o commit e devolve o diff deles. */
  async stage(paths: readonly string[]): Promise<string> {
    if (!paths.length) return '';
    await this.git.raw(['add', '-A', '--', ...paths]);
    return this.git.raw(['diff', '--cached', '--no-color', '--', ...paths]);
  }

  /** Separa para o commit os arquivos destes caminhos que o git ignora. Só para as cópias do app, nunca no projeto da pessoa. */
  async stageIgnored(paths: readonly string[]): Promise<void> {
    const files = await this.leftOut(paths);
    if (!files.length) return;
    await runWithInput(['add', '-f', '--pathspec-from-file=-', '--pathspec-file-nul'], files.map((file) => `:(literal)${file}`), { cwd: this.dir });
  }

  /** Tira os caminhos do que está preparado para o commit, sem mexer nos arquivos. */
  async unstage(paths: readonly string[]): Promise<void> {
    if (paths.length) await this.git.raw(['reset', '-q', '--', ...paths]);
  }

  /** O que a pessoa começou e não terminou. Cancelado, ele apaga do disco o que entrou no stage ou em commit depois. */
  async underway(): Promise<'merge' | 'rebase' | 'cherry-pick' | 'revert' | null> {
    const marks = [['rebase-merge', 'rebase'], ['rebase-apply', 'rebase'], ['MERGE_HEAD', 'merge'], ['CHERRY_PICK_HEAD', 'cherry-pick'], ['REVERT_HEAD', 'revert']] as const;
    const out = await this.git.raw(['rev-parse', ...marks.flatMap(([file]) => ['--git-path', file]), '--show-ref-format']);
    const paths = out.split('\n');
    const found = marks.find((_, i) => existsSync(resolve(this.dir, paths[i]!)))?.[1];
    if (found) return found;
    // Em repositório reftable, estes dois ficam na tabela de referências, e não em arquivo. Um git sem
    // reftable devolve a própria opção.
    if (paths[marks.length] === 'reftable')
      for (const [ref, name] of marks.slice(3)) if (await this.git.raw(['rev-parse', '--verify', '-q', ref]).catch(() => '')) return name;
    return null;
  }

  /**
   * O que está preparado em cada arquivo dos caminhos, contado da raiz do repositório. Em conflito, são
   * até três linhas. O arquivo só anunciado (`git add -N`) vem sem nenhuma: nada dele está preparado.
   */
  async staged(paths: readonly string[]): Promise<Map<string, string[]>> {
    const out = await this.git.raw(['ls-files', '-s', '-z', '--full-name', '--', ...paths]);
    const entries = new Map<string, string[]>();
    for (const line of out.split('\0').filter(Boolean)) {
      const path = line.slice(line.indexOf('\t') + 1);
      entries.set(path, [...(entries.get(path) ?? []), line]);
    }
    // O `ls-files` mostra o anunciado como um arquivo vazio preparado.
    const empty = [...entries].filter(([, lines]) => EMPTY_BLOBS.some((blob) => lines[0]!.includes(blob)));
    if (!empty.length) return entries;
    // Só ele muda de situação conforme a opção. O disco não entra na conta: o arquivo pode já ter sido apagado.
    const against = async (option: string) => {
      const fields = (await this.git.raw(['diff', '--cached', option, '--name-status', '--no-renames', '--no-relative', '-z', '--', ...paths])).split('\0');
      return new Map(fields.flatMap((path, i) => (i % 2 ? [[path, fields[i - 1]] as const] : [])));
    };
    const [visible, invisible] = await Promise.all([against('--ita-visible-in-index'), against('--ita-invisible-in-index')]);
    for (const [path] of empty) if (visible.get(path) !== invisible.get(path)) entries.set(path, []);
    return entries;
  }

  /** Põe o stage desses caminhos como `staged` o devolveu, sem mexer nos arquivos nem no resto do stage. */
  async restoreStaged(paths: readonly string[], before: Map<string, string[]>): Promise<void> {
    const now = await this.staged(paths);
    const changed = [...new Set([...before.keys(), ...now.keys()])].filter((path) => before.get(path)?.join() !== now.get(path)?.join());
    if (!changed.length) return;
    const zeros = '0'.repeat((await this.objectFormat()) === 'sha256' ? 64 : 40);
    // O modo 0 tira o caminho. Numa chamada só, o git troca o stage inteiro ou nada.
    const lines = changed.flatMap((path) => [`0 ${zeros}\t${path}`, ...(before.get(path) ?? [])]);
    await runWithInput(['update-index', '-z', '--index-info'], lines, { cwd: this.dir });
    const announced = changed.filter((path) => before.get(path)?.length === 0);
    if (announced.length) await this.announce(announced);
  }

  /** O formato dos hashes do repositório. Um git sem SHA-256 devolve a própria opção. */
  private async objectFormat(): Promise<'sha1' | 'sha256'> {
    return (await this.git.raw(['rev-parse', '--show-object-format'])).trim() === 'sha256' ? 'sha256' : 'sha1';
  }

  /**
   * `git add -N`, com os caminhos contados da raiz. O `--index-info` não sabe anunciar, e o `add` exige o
   * arquivo no disco, onde ele pode não estar mais: roda numa pasta temporária, com arquivos vazios no lugar.
   */
  private async announce(paths: readonly string[]): Promise<void> {
    const gitDir = (await this.git.raw(['rev-parse', '--absolute-git-dir'])).trim();
    const folder = await mkdtemp(join(tmpdir(), 'lintel-stage-'));
    try {
      for (const path of paths) {
        await mkdir(dirname(join(folder, path)), { recursive: true });
        await writeFile(join(folder, path), '');
      }
      const env = { ...process.env, GIT_DIR: gitDir, GIT_WORK_TREE: folder };
      await runWithInput(['add', '-N', '-f', '--pathspec-from-file=-', '--pathspec-file-nul'], paths.map((path) => `:(literal)${path}`), { cwd: folder, env });
    } finally {
      await rm(folder, { recursive: true, force: true }).catch(() => undefined);
    }
  }

  /**
   * Commit só do que foi separado. Com `paths`, só o que está preparado neles: o resto do stage
   * continua lá. Devolve null se não havia nada. Com `paths`, o commit recusado sem explicação vira erro.
   */
  async commitStaged(message: string, paths?: readonly string[]): Promise<string | null> {
    // Sem caminho nenhum, o `diff` olharia o stage inteiro.
    if (paths && !paths.length) return null;
    // O `diff` não lê caminhos de arquivo: vão aos lotes. Sem `paths`, uma chamada sobre o stage inteiro.
    const prepared = async () => {
      const files = new Set<string>();
      for (const batch of paths ? inBatches(paths) : [[]]) {
        const out = await this.git.raw(['diff', '--cached', '--name-only', '--no-renames', '--relative', '-z', '--', ...batch]);
        for (const file of out.split('\0')) if (file) files.add(file);
      }
      return files;
    };
    const found = await prepared();
    if (!found.size) return null;
    await this.ensureIdentity();
    if (!paths) return (await this.git.commit(message)).commit || null;
    // Os arquivos que o diff devolveu, e não `paths`: o git recusa o caminho que não conhece. Vão por um
    // arquivo fora do repositório (git 2.26 ou mais novo), porque podem não caber na linha de comando.
    const folder = await mkdtemp(join(tmpdir(), 'lintel-commit-'));
    try {
      const list = join(folder, 'caminhos');
      await writeFile(list, [...found].map((file) => `:(literal)${file}\0`).join(''), 'utf8');
      const refused = 'O commit foi recusado sem explicação. Confira os hooks do git deste projeto';
      let exitCode = 0;
      const git = simpleGit({ baseDir: this.dir, errors: (error, result) => ((exitCode = result.exitCode), error) });
      const result = await git.commit(message, undefined, { '--only': null, '--pathspec-from-file': list, '--pathspec-file-nul': null }).catch((error: Error) => {
        // Só avisos, como o da quebra de linha no Windows, não dizem por que ele recusou.
        if (error.message.split('\n').every((line) => !line.trim() || line.startsWith('warning: '))) throw new Error(refused, { cause: error });
        // O git sai com 1 quando um hook recusa, e quase sempre com 128 nas falhas dele. Na dúvida, vale como
        // hook: mostrar um texto cru do git é feio, mas esconder por que o hook recusou deixaria a pessoa sem saída.
        // `Error building trees` na última linha é do git, mesmo com 1: ele monta as árvores depois do hook.
        const hook = exitCode === 1 && !/^error: cannot (spawn|run|exec) /m.test(error.message) && !/(^|\n)error: Error building trees\s*$/.test(error.message);
        throw hook ? new HookRefusal(error.message, { cause: error }) : error;
      });
      // O hook que sai com erro e calado não vira erro no simple-git.
      if (!result.commit && (await prepared()).size) throw new Error(refused);
      return result.commit || null;
    } finally {
      await rm(folder, { recursive: true, force: true }).catch(() => undefined);
    }
  }

  /**
   * Diff unificado entre dois commits, nos caminhos dados (aceita pathspec `:(glob)`). Sem `from`,
   * compara com a árvore vazia: tudo do `to` aparece como entrado.
   */
  async diff(from: string | null, to: string, paths: readonly string[]): Promise<string> {
    const base = from ?? EMPTY_TREE[await this.objectFormat()];
    return this.git.raw(['-c', 'core.quotepath=false', 'diff', '--no-color', '--no-renames', '--unified=3', base, to, '--', ...paths]);
  }

  /** Quais destes caminhos o `.gitignore` cobre, versionados ou não. Com `/` no fim, é uma pasta. */
  async ignored(paths: readonly string[]): Promise<string[]> {
    const found: string[] = [];
    for (const batch of inBatches(paths)) {
      const out = await this.git.raw(['-c', 'core.quotepath=false', 'check-ignore', '--no-index', '--', ...batch]);
      found.push(...out.split('\n').filter(Boolean));
    }
    return found;
  }

  /** Arquivos do disco, nesses caminhos, que o git não versiona porque o projeto manda ignorar. */
  async leftOut(paths: readonly string[]): Promise<string[]> {
    if (!paths.length) return [];
    const out = await this.git.raw(['ls-files', '-o', '-i', '--exclude-standard', '-z', '--', ...paths.map((path) => `:(literal)${path}`)]);
    return out.split('\0').filter(Boolean);
  }

  /** Arquivos versionados dentro dos caminhos dados. */
  async listFiles(paths: readonly string[]): Promise<string[]> {
    const out = await this.git.raw(['ls-files', '-z', '--', ...paths]);
    return out.split('\0').filter(Boolean);
  }

  /** Os versionados cujas mudanças o git percebe: fora os marcados com `skip-worktree` ou `assume-unchanged`. */
  async watched(paths: readonly string[]): Promise<string[]> {
    const out = await this.git.raw(['ls-files', '-v', '-z', '--', ...paths.map((path) => `:(literal)${path}`)]);
    return out.split('\0').filter((line) => line.startsWith('H ')).map((line) => line.slice(2));
  }

  /** Diz se um texto é o do arquivo no último commit. Uma chamada só do git, para muitos arquivos. */
  async sameAsHead(paths: readonly string[]): Promise<(path: string, text: string) => boolean> {
    const out = await this.git.raw(['ls-tree', '-r', '-z', 'HEAD', '--', ...paths]);
    const blobs = new Map(out.split('\0').filter(Boolean).map((line) => [line.slice(line.indexOf('\t') + 1), line.split(/[ \t]/)[2]!]));
    return (path, text) => {
      const blob = blobs.get(path);
      // O git pode trocar a quebra de linha ao guardar.
      return blob !== undefined && [text, text.replaceAll('\r\n', '\n')].some((content) => blobHash(content, blob.length) === blob);
    };
  }
}

/** O nome que o git dá ao conteúdo, em SHA-1 (40 letras) ou SHA-256. */
function blobHash(text: string, length: number): string {
  const bytes = Buffer.from(text);
  return createHash(length === 40 ? 'sha1' : 'sha256').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
}

export interface TagInfo {
  name: string;
  /** O commit para onde a tag aponta. */
  commit: string;
  date: string;
  message: string;
}

export interface FileChange {
  /** Relativo à pasta do repositório, com `/`. */
  path: string;
  /** Arquivo novo, que o git ainda não conhece. */
  untracked: boolean;
}

/** Versão do git do sistema, ou null se ele não estiver instalado. */
export async function gitVersion(): Promise<string | null> {
  const version = await readGitVersion();
  if (version) return version;
  // Instalado com o Lintel aberto: o PATH novo ainda não está neste processo.
  await refreshPath();
  return readGitVersion();
}

async function readGitVersion(): Promise<string | null> {
  try {
    const version = await simpleGit().version();
    return version.installed ? `${version.major}.${version.minor}.${version.patch}` : null;
  } catch {
    return null;
  }
}
