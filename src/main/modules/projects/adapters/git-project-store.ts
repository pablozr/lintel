import { existsSync } from 'node:fs';
import { appendFile, lstat, mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import { stringify } from 'yaml';
import type { StageDocument, StageVersion } from '../../../../shared/contracts';
import { CommitMemo, GitRepo } from '../../../platform/git';
import { approverOf, parseApprovalTag, type ApprovalTag } from '../domain/approval';
import { commitMessage, parseProjectMeta, PROJECT_FOLDERS, type ProjectMeta } from '../domain/project';
import type { ProjectStore } from '../ports';

const META_FILE = 'projeto.yaml';
/** Dados que também contam a mudança entre versões: sem eles, uma versão que só mexe neles pareceria vazia. */
const DATA_FILES = ['diagrama.mmd', 'decisoes.yaml', 'requisitos.yaml', 'roadmap.yaml', 'adrs.yaml'];
/** Um `.md` maior que isso não é documento de etapa: fica fora do painel. */
const MAX_DOCUMENT_BYTES = 1024 * 1024;

/** Áudio bruto fica fora do git (ADR-0018). */
const PARTIAL_AUDIO = '*.wav.part';
/** O temporário de uma gravação do app: se o app cair no meio, a sobra não entra em commit. */
const APP_TEMP = '*.lintel-tmp';
const GITIGNORE = `# Áudio bruto não vai para o git (ADR-0018). Só a transcrição em texto entra.
reunioes/**/*.wav
*.wav
${PARTIAL_AUDIO}
${APP_TEMP}
*.mp3
*.m4a
*.ogg
*.opus
*.flac
*.webm
`;

/** Projeto = pasta com git e um `projeto.yaml` na raiz (ADR-0008). */
/** Linhas de contexto do diff: mais do que um documento tem. */
const WHOLE_FILE = 1_000_000;

export class GitProjectStore implements ProjectStore {
  private readonly drift = new CommitMemo<number>();

  async exists(dir: string): Promise<boolean> {
    return existsSync(dir);
  }

  async create(dir: string, meta: ProjectMeta): Promise<void> {
    await mkdir(dir, { recursive: true });
    if ((await readdir(dir)).length > 0) throw new Error(`A pasta ${dir} já tem arquivos. Escolha uma pasta vazia ou crie uma nova no seletor.`);
    for (const folder of PROJECT_FOLDERS) {
      await mkdir(join(dir, folder));
      // O git não guarda pasta vazia; o .gitkeep mantém a estrutura no primeiro commit.
      await writeFile(join(dir, folder, '.gitkeep'), '');
    }
    await writeFile(join(dir, '.gitignore'), GITIGNORE);
    await writeMeta(dir, meta);
    const git = new GitRepo(dir);
    await git.init();
    await git.commitAll(commitMessage.create(meta.name));
  }

  async read(dir: string): Promise<ProjectMeta | null> {
    const source = await readFile(join(dir, META_FILE), 'utf8').catch(() => null);
    const meta = source === null ? null : parseProjectMeta(source);
    if (meta) await ignoreLeftovers(dir);
    return meta;
  }

  async hasFullHistory(dir: string): Promise<boolean> {
    return new GitRepo(dir).hasFullHistory();
  }

  async saveMeta(dir: string, meta: ProjectMeta, message: string): Promise<void> {
    await writeMeta(dir, meta);
    await new GitRepo(dir).commitAll(message);
  }

  async findProjects(root: string): Promise<string[]> {
    let entries;
    try {
      entries = await readdir(root, { withFileTypes: true });
    } catch {
      return [];
    }
    return entries
      .filter((entry) => entry.isDirectory() && existsSync(join(root, entry.name, META_FILE)))
      .map((entry) => join(root, entry.name));
  }

  async history(dir: string, paths: readonly string[]): Promise<StageVersion[]> {
    return new GitRepo(dir).log(...paths);
  }

  /** Para decidir a divisão da tela basta achar o primeiro documento, sem ler o conteúdo. */
  async hasDocument(dir: string, paths: readonly string[]): Promise<boolean> {
    for (const path of paths) {
      const target = join(dir, path);
      if (!existsSync(target)) continue;
      const info = await stat(target);
      if (!info.isDirectory()) {
        if (target.endsWith('.md') && info.size <= MAX_DOCUMENT_BYTES) return true;
        continue;
      }
      // readdir recursivo visitaria todas as reuniões antes de devolver a primeira nota.
      const pending = [target];
      while (pending.length) {
        const folder = pending.pop()!;
        for (const entry of await readdir(folder, { withFileTypes: true })) {
          if (entry.isDirectory()) pending.push(join(folder, entry.name));
          if (!entry.isFile() || !entry.name.endsWith('.md')) continue;
          if ((await stat(join(folder, entry.name))).size <= MAX_DOCUMENT_BYTES) return true;
        }
      }
    }
    return false;
  }

  async documents(dir: string, [folder, ...extras]: readonly string[]): Promise<StageDocument[]> {
    if (!folder) return [];
    const documents: StageDocument[] = [];
    // O caminho dos documentos da pasta parte dela; o dos extras, da raiz do projeto.
    const from = (base: string, files: readonly string[]) => files.map((file) => ({ base, file }));
    const files = [...from(join(dir, folder), await markdownFiles(join(dir, folder)))];
    for (const extra of extras) files.push(...from(dir, await markdownFiles(join(dir, extra))));
    for (const { base, file } of files) {
      if ((await stat(file)).size > MAX_DOCUMENT_BYTES) continue;
      documents.push({ path: relative(base, file).split(sep).join('/'), content: await readFile(file, 'utf8') });
    }
    return documents;
  }

  async restore(dir: string, paths: readonly string[], hash: string, message: string, pendingMessage: string): Promise<void> {
    const git = new GitRepo(dir);
    await git.commitAll(pendingMessage);
    for (const path of paths) await git.restorePath(hash, path);
    await git.commitAll(message);
  }

  async diff(dir: string, paths: readonly string[], from: string | null, to: string): Promise<string> {
    const files = paths.flatMap((path) => path.endsWith('.md')
      ? [path]
      : [`:(glob)${path}/**/*.md`, ...DATA_FILES.map((file) => `${path}/${file}`)]);
    return new GitRepo(dir).diff(from, to, files, WHOLE_FILE);
  }

  async approvals(dir: string): Promise<ApprovalTag[]> {
    const tags = await new GitRepo(dir).annotatedTags('*-aprovado-v*');
    return tags.flatMap((tag) => {
      const parsed = parseApprovalTag(tag.name);
      return parsed ? [{ ...parsed, commit: tag.commit, by: approverOf(tag.message), date: tag.date }] : [];
    });
  }

  async stateApprovals(dir: string): Promise<Omit<ApprovalTag, 'stage'>[]> {
    const tags = await new GitRepo(dir).annotatedTags('atual-aprovado-v*');
    return tags.flatMap((tag) => {
      const version = Number(/^atual-aprovado-v(\d+)$/.exec(tag.name)?.[1]);
      return version ? [{ version, commit: tag.commit, by: approverOf(tag.message), date: tag.date }] : [];
    });
  }

  hasPending(dir: string, paths: readonly string[]): Promise<boolean> {
    return new GitRepo(dir).hasChanges(paths);
  }

  async commitPending(dir: string, paths: readonly string[], message: string): Promise<void> {
    const git = new GitRepo(dir);
    await git.stage(paths);
    await git.commitStaged(message, paths);
  }

  async approve(dir: string, paths: readonly string[], tag: string, message: string): Promise<void> {
    const git = new GitRepo(dir);
    const commit = await git.lastCommit(...paths);
    if (!commit) throw new Error(`A pasta ${paths[0]} ainda não tem versão para aprovar.`);
    await git.tag(tag, message, commit);
  }

  head(dir: string): Promise<string | null> {
    return new GitRepo(dir).head();
  }

  async changedSince(dir: string, hash: string, paths: readonly string[], head = 'HEAD'): Promise<boolean> {
    if (!paths.length || hash === head) return false;
    return (await this.drift.get([hash, head], [dir, ...paths], () => new GitRepo(dir).commitsSince(hash, paths, head))) > 0;
  }
}

/** Os `.md` de uma pasta e das subpastas, ou o próprio caminho se ele for um `.md`. */
async function markdownFiles(path: string): Promise<string[]> {
  if (!existsSync(path)) return [];
  if (!(await stat(path)).isDirectory()) return path.endsWith('.md') ? [path] : [];
  const entries = await readdir(path, { recursive: true, withFileTypes: true });
  return entries
    .filter((e) => e.isFile() && e.name.endsWith('.md'))
    .map((e) => join(e.parentPath, e.name))
    .sort();
}

/** Em projetos antigos, atualiza a exclusão local sem alterar o .gitignore versionado. */
async function ignoreLeftovers(dir: string): Promise<void> {
  const ignore = join(dir, '.gitignore');
  const listed = existsSync(ignore) ? (await readFile(ignore, 'utf8')).split(/\r?\n/) : [];
  let missing = [PARTIAL_AUDIO, APP_TEMP].filter((pattern) => !listed.includes(pattern));
  if (!missing.length) return;
  const git = join(dir, '.git');
  if (!existsSync(git) || !(await lstat(git)).isDirectory()) return;
  const info = join(git, 'info');
  if (!existsSync(info)) await mkdir(info, { recursive: true });
  if (!(await lstat(info)).isDirectory()) throw new Error('Pasta .git/info inválida.');
  const exclude = join(info, 'exclude');
  const entry = await lstat(exclude).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== 'ENOENT') throw error;
    return null;
  });
  if (entry) {
    if (!entry.isFile()) throw new Error('Arquivo .git/info/exclude inválido.');
    const excluded = (await readFile(exclude, 'utf8')).split(/\r?\n/);
    missing = missing.filter((pattern) => !excluded.includes(pattern));
    if (!missing.length) return;
  }
  await appendFile(exclude, `\n${missing.join('\n')}\n`);
}

async function writeMeta(dir: string, meta: ProjectMeta): Promise<void> {
  const body = stringify({
    id: meta.id,
    nome: meta.name,
    criadoEm: meta.createdAt,
    arquivado: meta.archived,
    ...(meta.audioDays ? { apagarAudioAposDias: meta.audioDays } : {}),
    ...(meta.hiddenNames ? { ocultarDados: { nomes: meta.hiddenNames } } : {}),
    ...(meta.vocabulary ? { vocabulario: meta.vocabulary } : {}),
  });
  await writeFile(join(dir, META_FILE), `# Projeto do Lintel. O app relê este arquivo ao abrir o projeto.\n${body}`);
}
