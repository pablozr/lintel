import { existsSync } from 'node:fs';
import { lstat, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import type { StageId } from '../../../../shared/contracts';
import { GitRepo } from '../../../platform/git';
import { isDocument } from '../domain/write-scope';
import type { Mask, RedactedCopy } from '../ports';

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
    const copy = new GitRepo(dir);
    // Sem a identidade do git da pessoa: o provedor pode lê-la.
    if (!(await this.exists(dir))) await copy.init({ anonymous: true });

    const kept = new Set<string>();
    const leftOut: string[] = [];
    const project = new GitRepo(projectDir);
    // Com a pasta da etapa no `.gitignore`, sem isto o agente não veria o que já existe nela.
    const unversioned = (await project.leftOut(scope)).filter(isDocument);
    for (const path of [...(await project.listFiles(['.'])), ...unversioned]) {
      // O modelo do PDF é só apresentação: não vai ao agente (ADR-0041).
      if (path.toLowerCase().startsWith('modelo/')) continue;
      const content = await readText(join(projectDir, path));
      if (content === null) {
        leftOut.push(path);
        continue;
      }
      const target = mask.path(path);
      kept.add(target);
      await writeText(join(dir, target), mask.content(path, content));
    }
    // Os ignorados que sobraram de outra execução passariam por trabalho desta.
    for (const path of [...(await copy.listFiles(['.'])), ...(await copy.leftOut(scope))])
      if (!kept.has(path)) await rm(join(dir, path), { recursive: true, force: true });
    return leftOut;
  }

  async bringBack(files: readonly { from: string; to: string }[], unmask: (text: string) => string): Promise<void> {
    const changes: { to: string; content: string | null }[] = [];
    for (const { from, to } of files) {
      const info = await lstat(from).catch(() => null);
      if (info && !info.isFile()) throw new Error(`O agente criou algo que não é um arquivo comum: ${to}`);
      const content = info ? await readText(from) : null;
      if (info && content === null) throw new Error(`O agente criou um arquivo que não é texto: ${to}`);
      changes.push({ to, content: content === null ? null : unmask(content) });
    }
    await writeAll(changes);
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
  const bytes = await readFile(file);
  if (bytes.includes(0)) return null;
  try {
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    return null;
  }
}

/** Ou tudo é gravado, ou o que já foi volta ao que era. */
async function writeAll(changes: readonly { to: string; content: string | null }[]): Promise<void> {
  const before: { to: string; content: Buffer | null }[] = [];
  try {
    for (const { to, content } of changes) {
      before.push({ to, content: await readFile(to).catch(missing) });
      await (content === null ? rm(to, { force: true }) : writeText(to, content));
    }
  } catch (error) {
    const stuck: string[] = [];
    for (const { to, content } of before.reverse()) {
      await (content === null ? rm(to, { force: true }) : writeFile(to, content)).catch(async () => {
        // Um arquivo que não aceita gravação pode nem ter mudado.
        if (!(await holds(to, content))) stuck.push(to);
      });
    }
    if (!stuck.length) throw error;
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`${reason}. Não voltaram ao que eram: ${stuck.join(', ')}`, { cause: error });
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
  if (error.code === 'ENOENT') return null;
  throw error;
}

async function writeText(file: string, content: string): Promise<void> {
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, content);
}
