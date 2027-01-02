import { existsSync } from 'node:fs';
import { lstat, mkdir, readdir, readFile, rm, unlink, writeFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import type { StageId } from '../../../../shared/contracts';
import { GitRepo } from '../../../platform/git';
import { ignoredGoesToAgent, isDependency } from '../domain/write-scope';
import type { BroughtFile, Mask, NotBrought, RedactedCopy } from '../ports';
import { crossesLink, filesWithoutLinks } from './links';

/** Cópias em `<raiz>/<projeto>/<lista>/<etapa>`, cada uma com o próprio git, sem o histórico do projeto. */
export class GitRedactedCopy implements RedactedCopy {
  constructor(private readonly root: string) {}

  dir(projectId: string, fingerprint: string, stage: StageId): string {
    return join(this.root, projectId, fingerprint, stage);
  }

  async exists(dir: string): Promise<boolean> {
    return existsSync(join(dir, '.git'));
  }

  async refresh(projectDir: string, dir: string, mask: Mask, scope: readonly string[]): Promise<string[]> {
    await this.removeOtherLists(dirname(dir));
    await mkdir(dir, { recursive: true });
    await this.cutLinks(dir);
    const copy = new GitRepo(dir);
    // Sem a identidade do git da pessoa: o provedor pode lê-la.
    if (!(await this.exists(dir))) await copy.init({ anonymous: true });

    const kept = new Set<string>();
    const leftOut: string[] = [];
    const project = new GitRepo(projectDir);
    // Com a pasta da etapa no `.gitignore`, sem isto o agente não veria o que já existe nela.
    const versioned = await project.listFiles(['.']);
    const known = new Set(versioned.map((path) => path.toLowerCase()));
    const loose: string[] = [];
    for (const entry of scope)
      for (const path of await filesWithoutLinks(projectDir, entry, isDependency)) if (!known.has(path.toLowerCase()) && ignoredGoesToAgent(path)) loose.push(path);
    for (const path of [...versioned, ...(await project.ignored(loose))]) {
      // O modelo do PDF é só apresentação: não vai ao agente (ADR-0041).
      if (path.toLowerCase().startsWith('modelo/')) continue;
      const content = await readText(join(projectDir, path)).catch((error: unknown) => {
        throw new Error(`Não deu para ler ${path}, e nada foi enviado ao agente. ${reason(error)}`, { cause: error });
      });
      if (content === null) {
        leftOut.push(path);
        continue;
      }
      const target = mask.path(path);
      kept.add(target);
      // Apagado antes: se o agente fez dele um hard link, gravar por cima mudaria o arquivo de fora.
      await rm(join(dir, target), { recursive: true, force: true });
      await writeText(join(dir, target), mask.content(path, content));
    }
    // Os ignorados que sobraram de outra execução passariam por trabalho desta.
    for (const path of [...(await copy.listFiles(['.'])), ...(await copy.leftOut(scope))])
      if (!kept.has(path)) await rm(join(dir, path), { force: true });
    return leftOut;
  }

  async cutLinks(dir: string): Promise<string[]> {
    const links: string[] = [];
    const visit = async (folder: string): Promise<void> => {
      for (const entry of await readdir(join(dir, folder), { withFileTypes: true })) {
        const path = folder + entry.name;
        const file = join(dir, path);
        // `unlink` tira só o link, mesmo o que aponta para uma pasta.
        if (entry.isSymbolicLink() && (await lstat(file)).isSymbolicLink()) {
          await unlink(file);
          links.push(path);
        } else if (entry.name.toLowerCase() === '.git') {
          // O da cópia é uma pasta. Um arquivo no lugar faria o git trabalhar em outro repositório.
          if (folder || !entry.isDirectory()) await rm(file, { recursive: true, force: true, maxRetries: 3 });
        } else if (entry.isDirectory()) await visit(`${path}/`);
      }
    };
    await visit('');
    return links;
  }

  async bringBack(projectDir: string, files: readonly BroughtFile[], unmask: (text: string) => string): Promise<NotBrought> {
    const changes: Change[] = [];
    for (const { from, ...rest } of files) {
      const { to } = rest;
      const info = await lstat(from).catch(missing);
      if (info && !info.isFile()) throw new Error(`O agente criou algo que não é um arquivo comum: ${to}`);
      // A cópia nasce sem nenhum: o conteúdo seria o de um arquivo que pode estar fora dela.
      if (info && info.nlink > 1) throw new Error(`O agente criou um hard link, um segundo nome para outro arquivo, em ${to}. ${NOTHING_IN}`);
      const content = info
        ? await readText(from).catch((error: unknown) => {
            throw new Error(`Não deu para ler o que o agente escreveu em ${to}. ${NOTHING_IN} ${reason(error)}`, { cause: error });
          })
        : null;
      if (info && content === null) throw new Error(`O agente criou um arquivo que não é texto: ${to}`);
      changes.push({ ...rest, content: content === null ? null : unmask(content) });
    }
    return writeAll(projectDir, changes);
  }

  /** O histórico de uma cópia feita com outra lista ainda teria os nomes que entraram agora. */
  private async removeOtherLists(current: string): Promise<void> {
    const lists = await readdir(dirname(current)).catch(() => []);
    for (const list of lists)
      if (list !== basename(current)) await rm(join(dirname(current), list), { recursive: true, force: true, maxRetries: 3 });
  }
}

/** O texto do arquivo, ou null se ele for binário, link ou não estiver em UTF-8. */
async function readText(file: string): Promise<string | null> {
  if (!(await lstat(file)).isFile()) return null;
  return decode(await readFile(file));
}

function decode(bytes: Buffer): string | null {
  if (bytes.includes(0)) return null;
  try {
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    return null;
  }
}

const NOTHING_IN = 'Por isso, nada do que o agente fez entrou no projeto.';

function reason(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

interface Change extends Omit<BroughtFile, 'from'> {
  content: string | null;
}

/** Ou tudo é gravado, ou o que já foi volta ao que era. Devolve os que era para deixar como estavam. */
async function writeAll(projectDir: string, changes: readonly Change[]): Promise<NotBrought> {
  const before: (Change & { file: string; was: Buffer | null })[] = [];
  const left: NotBrought = { kept: [], linked: [] };
  let writing = '';
  try {
    for (const change of changes) {
      const { to, content, unchanged, stopAtLink } = change;
      const file = join(projectDir, to);
      writing = to;
      if (stopAtLink && (await crossesLink(projectDir, to))) {
        left.linked.push(to);
        continue;
      }
      const info = unchanged ? await lstat(file).catch(missing) : null;
      const was = info && !info.isFile() ? null : await readFile(file).catch(missing);
      if (unchanged && info && !(was && unchanged(decode(was)))) {
        left.kept.push(to);
        continue;
      }
      before.push({ ...change, file, was });
      await (content === null ? rm(file, { force: true }) : writeText(file, content));
    }
    return left;
  } catch (error) {
    const stuck: string[] = [];
    for (const { to, file, was, stopAtLink } of before.reverse()) {
      try {
        if (stopAtLink && (await crossesLink(projectDir, to))) stuck.push(to);
        else await (was === null ? rm(file, { force: true }) : writeFile(file, was));
      } catch {
        // Um arquivo que não aceita gravação pode nem ter mudado.
        if (!(await holds(file, was))) stuck.push(to);
      }
    }
    const failed = `Não deu para gravar ${writing} no projeto.`;
    if (!stuck.length) throw new Error(`${failed} ${NOTHING_IN} ${reason(error)}`, { cause: error });
    throw new Error(`${failed} ${reason(error)}. Não voltaram ao que eram: ${stuck.join(', ')}`, { cause: error });
  }
}

/** O arquivo está como era? `null`: não existia. */
async function holds(file: string, content: Buffer | null): Promise<boolean> {
  try {
    const now = await readFile(file);
    return content !== null && now.equals(content);
  } catch (error) {
    return content === null && (error as NodeJS.ErrnoException).code === 'ENOENT';
  }
}

function missing(error: NodeJS.ErrnoException): null {
  if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return null;
  throw error;
}

async function writeText(file: string, content: string): Promise<void> {
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, content);
}
