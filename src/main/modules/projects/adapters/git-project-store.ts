import { existsSync } from 'node:fs';
import { mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import { parse, stringify } from 'yaml';
import type { StageDocument, StageVersion } from '../../../../shared/contracts';
import { GitRepo } from '../../../platform/git';
import { approverOf, parseApprovalTag, type ApprovalTag } from '../domain/approval';
import { commitMessage, PROJECT_FOLDERS, toAudioDays, toHiddenNames, toVocabulary, type ProjectMeta } from '../domain/project';
import type { ProjectStore } from '../ports';

const META_FILE = 'projeto.yaml';
/** Dados que também contam a mudança entre versões: sem eles, uma versão que só mexe neles pareceria vazia. */
const DATA_FILES = ['diagrama.mmd', 'decisoes.yaml', 'requisitos.yaml', 'roadmap.yaml', 'adrs.yaml'];
/** Um `.md` maior que isso não é documento de etapa: fica fora do painel. */
const MAX_DOCUMENT_BYTES = 1024 * 1024;

/** Áudio bruto fica fora do git (ADR-0018). */
const GITIGNORE = `# Áudio bruto não vai para o git (ADR-0018). Só a transcrição em texto entra.
reunioes/**/*.wav
*.wav
*.mp3
*.m4a
*.ogg
*.opus
*.flac
*.webm
`;

/** Projeto = pasta com git e um `projeto.yaml` na raiz (ADR-0008). */
export class GitProjectStore implements ProjectStore {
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
    let raw: unknown;
    try {
      raw = parse(await readFile(join(dir, META_FILE), 'utf8'));
    } catch {
      return null;
    }
    if (!raw || typeof raw !== 'object') return null;
    const { id, nome, criadoEm, arquivado, apagarAudioAposDias, ocultarDados, vocabulario } = raw as Record<string, unknown>;
    if (typeof id !== 'string' || typeof nome !== 'string' || !id || !nome) return null;
    const audioDays = toAudioDays(apagarAudioAposDias);
    const hiddenNames = toHiddenNames(ocultarDados);
    const vocabulary = toVocabulary(vocabulario);
    return {
      id,
      name: nome,
      createdAt: typeof criadoEm === 'string' ? criadoEm : criadoEm instanceof Date ? criadoEm.toISOString() : '',
      archived: arquivado === true,
      ...(audioDays ? { audioDays } : {}),
      ...(hiddenNames ? { hiddenNames } : {}),
      ...(vocabulary ? { vocabulary } : {}),
    };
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

  async diff(dir: string, [folder, ...extras]: readonly string[], from: string | null, to: string): Promise<string> {
    return new GitRepo(dir).diff(from, to, [
      ...[folder, ...extras].map((path) => (path?.endsWith('.md') ? path : `:(glob)${path}/**/*.md`)),
      ...DATA_FILES.map((file) => `${folder}/${file}`),
    ]);
  }

  async approvals(dir: string): Promise<ApprovalTag[]> {
    const tags = await new GitRepo(dir).annotatedTags('*-aprovado-v*');
    return tags.flatMap((tag) => {
      const parsed = parseApprovalTag(tag.name);
      return parsed ? [{ ...parsed, commit: tag.commit, by: approverOf(tag.message), date: tag.date }] : [];
    });
  }

  async approve(dir: string, paths: readonly string[], tag: string, message: string): Promise<void> {
    const git = new GitRepo(dir);
    const commit = await git.lastCommit(...paths);
    if (!commit) throw new Error(`A pasta ${paths[0]} ainda não tem versão para aprovar.`);
    await git.tag(tag, message, commit);
  }

  async changedSince(dir: string, hash: string, paths: readonly string[]): Promise<boolean> {
    return paths.length > 0 && (await new GitRepo(dir).commitsSince(hash, paths)) > 0;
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
