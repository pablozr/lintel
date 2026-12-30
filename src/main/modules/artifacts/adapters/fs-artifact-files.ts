import { randomUUID } from 'node:crypto';
import { existsSync, readdirSync } from 'node:fs';
import { lstat, mkdir, readdir, readFile, realpath, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { MEETINGS_FOLDER, quotableSegments, transcriptFiles } from '../../meetings';
import type { MeetingSegments, QuotedSegment } from '../domain/requirements';
import type { ArtifactFiles } from '../ports';

/** Os arquivos dos artefatos no disco do projeto. As falas vêm do `transcricao.json` de cada reunião. */
export class FsArtifactFiles implements ArtifactFiles {
  /** Null só se o arquivo não existe: quem chama monta do zero o que vier null, e gravaria por cima. */
  async read(dir: string, path: string): Promise<string | null> {
    let text = '';
    try {
      if (await unlocked(async () => void (text = await readFile(join(dir, path), 'utf8')))) return text;
    } catch (error) {
      const { code } = error as NodeJS.ErrnoException;
      if (code === 'ENOENT') return null;
      throw new Error(`Não deu para ler ${path} (${code}).`, { cause: error });
    }
    throw new Error(`Não deu para ler ${path}: outro programa está usando o arquivo, ou falta permissão. Feche o programa e tente de novo.`);
  }

  async write(dir: string, path: string, text: string): Promise<void> {
    const file = join(dir, path);
    await mkdir(dirname(file), { recursive: true });
    // Trocar um link pelo temporário deixaria o destino dele para trás: a gravação passa por ele.
    if ((await lstatOrNull(file))?.isSymbolicLink()) return writeFile(file, text, 'utf8');
    // Gravado ao lado e trocado de uma vez: uma queda no meio não deixa o arquivo pela metade.
    const temp = `${file}.${randomUUID()}.lintel-tmp`;
    try {
      await writeFile(temp, text, 'utf8');
      // Outro programa pode segurar o destino no Windows. A troca falha, mas gravar direto ainda funciona.
      if (!(await unlocked(() => rename(temp, file)))) await writeFile(file, text, 'utf8');
    } finally {
      await rm(temp, { force: true }).catch(() => undefined);
    }
  }

  async list(dir: string, folder: string): Promise<string[]> {
    const base = join(dir, folder);
    if (!existsSync(base)) return [];
    return readdirSync(base, { withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => entry.name);
  }

  async remove(dir: string, path: string): Promise<void> {
    await assertInside(dir, dirname(path));
    await rm(join(dir, path));
  }

  async assertPlainFolder(dir: string, folder: string): Promise<void> {
    // No Windows, `Modelo` abre como `modelo`, mas o git e a cópia do agente veem outro caminho.
    const wrong = (await readdir(dir)).find((name) => name !== folder && name.toLowerCase() === folder.toLowerCase());
    if (wrong) throw new Error(`A pasta ${wrong} precisa se chamar ${folder}, em minúsculas.`);
    const info = await lstatOrNull(join(dir, folder));
    if (!info) return;
    if (!info.isDirectory()) throw new Error(`${folder} é um link para outro lugar, ou não é uma pasta. Use uma pasta dentro do projeto.`);
    await assertNoLinks(dir, folder);
  }

  async readBytes(dir: string, path: string, maxBytes: number): Promise<Uint8Array | null> {
    const file = join(dir, path);
    const info = await lstatOrNull(file);
    if (!info) return null;
    if (!info.isFile()) throw new Error(`${path} não é um arquivo comum.`);
    await assertInside(dir, path);
    if (info.size > maxBytes) throw new Error(`${path} passa de ${Math.round(maxBytes / 1024)} kB.`);
    return readFile(file);
  }

  async writeBytes(dir: string, path: string, bytes: Uint8Array): Promise<void> {
    const file = join(dir, path);
    await mkdir(dirname(file), { recursive: true });
    await assertInside(dir, dirname(path));
    const info = await lstatOrNull(file);
    if (info && !info.isFile()) throw new Error(`${path} não é um arquivo comum.`);
    await writeFile(file, bytes);
  }

  async meetingSegments(dir: string, names?: ReadonlySet<string>): Promise<MeetingSegments> {
    const root = join(dir, MEETINGS_FOLDER);
    const meetings = new Map<string, QuotedSegment[]>();
    if (names?.size === 0 || !existsSync(root)) return meetings;
    for (const entry of readdirSync(root, { withFileTypes: true })) {
      // O YAML só filtra nomes. O caminho sempre vem da entrada no disco.
      if (!entry.isDirectory() || (names && !names.has(entry.name))) continue;
      const text = await this.read(dir, `${MEETINGS_FOLDER}/${entry.name}/${transcriptFiles.json}`);
      const segments = text === null ? null : quotableSegments(text);
      if (segments) meetings.set(entry.name, segments);
    }
    return meetings;
  }
}

const LOCKED = new Set(['EPERM', 'EACCES', 'EBUSY']);

/** Insiste enquanto outro programa segura o arquivo. Falso se ele seguiu preso depois de algumas tentativas. */
async function unlocked(action: () => Promise<void>): Promise<boolean> {
  for (let attempt = 1; attempt <= 5; attempt++) {
    try {
      await action();
      return true;
    } catch (error) {
      if (!LOCKED.has((error as NodeJS.ErrnoException).code ?? '')) throw error;
      await new Promise((done) => setTimeout(done, attempt * 20));
    }
  }
  return false;
}

function lstatOrNull(path: string) {
  return lstat(path).catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') return null;
    throw error;
  });
}

/** Percorre a pasta sem seguir link: o `git add` dela levaria o que está do outro lado. */
async function assertNoLinks(dir: string, folder: string): Promise<void> {
  for (const name of await readdir(join(dir, folder))) {
    const path = `${folder}/${name}`;
    // `lstat`, e não o tipo do `readdir`: este chama de link também o arquivo só na nuvem (OneDrive).
    const info = await lstat(join(dir, path));
    if (info.isSymbolicLink()) throw new Error(`${path} é um link para outro lugar. Use uma pasta dentro do projeto.`);
    if (info.isDirectory()) await assertNoLinks(dir, path);
  }
}

/** Um link ou junção no caminho levaria a leitura ou a gravação para fora do projeto. */
async function assertInside(dir: string, path: string): Promise<void> {
  const expected = join(await realpath(dir), path);
  if ((await realpath(join(dir, path))).toLowerCase() !== expected.toLowerCase())
    throw new Error(`${path} é um link para outro lugar. Use um arquivo dentro da pasta do projeto.`);
}
