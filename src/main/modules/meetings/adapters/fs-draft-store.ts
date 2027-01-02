import { mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { DraftStore, StoredDraft } from '../ports/drafts';

const SUFFIX = '.json';
const LOCKED = new Set(['EPERM', 'EACCES', 'EBUSY']);

/**
 * Um arquivo por rascunho na pasta de dados do app, fora do projeto e do git (ADR-0018). Arquivo, e não
 * tabela: apagado, o texto não fica em página livre do SQLite, e o servidor MCP só abre o banco.
 */
export class FsDraftStore implements DraftStore {
  constructor(private readonly dir: string) {}

  list(): StoredDraft[] {
    const drafts: StoredDraft[] = [];
    for (const name of this.names()) {
      const file = join(this.dir, name);
      try {
        // A cópia que uma queda deixou no meio não vale: a anterior, inteira, está ao lado.
        if (!name.endsWith(SUFFIX)) rmSync(file, { force: true });
        else drafts.push(JSON.parse(readFileSync(file, 'utf8')) as StoredDraft);
      } catch (error) {
        // Ilegível não volta mais; preso por outro programa, fica para a próxima.
        if (error instanceof SyntaxError) this.remove(name.slice(0, -SUFFIX.length));
      }
    }
    return drafts;
  }

  write(draft: StoredDraft): void {
    mkdirSync(this.dir, { recursive: true });
    const file = join(this.dir, draft.id + SUFFIX);
    // Até o disco: o caso é a energia cair.
    writeFileSync(`${file}.tmp`, JSON.stringify(draft), { flush: true });
    renameSync(`${file}.tmp`, file);
  }

  remove(id: string): void {
    const file = join(this.dir, id + SUFFIX);
    for (const path of [`${file}.tmp`, file]) removeLocked(path);
  }

  private names(): string[] {
    try {
      return readdirSync(this.dir);
    } catch {
      return [];
    }
  }
}

/** O antivírus segura por instantes o arquivo recém-gravado. */
function removeLocked(path: string): void {
  for (let attempt = 1; ; attempt++) {
    try {
      return rmSync(path, { force: true });
    } catch (error) {
      if (attempt === 5 || !LOCKED.has((error as NodeJS.ErrnoException).code ?? '')) throw error;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20);
    }
  }
}

export function folderGone(dir: string): boolean {
  try {
    statSync(dir);
    return false;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'ENOENT';
  }
}
