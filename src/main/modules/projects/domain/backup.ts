/** A ficha da cópia. É escrita por último: pasta sem ela é cópia que não terminou. */
export const BACKUP_MANIFEST = 'copia.json';
/** Onde a pasta do projeto fica dentro da cópia, igual ao original. */
export const BACKUP_CONTENT = 'projeto';

export interface CopiedFile {
  /** Relativo à pasta do projeto, com `/`. */
  path: string;
  bytes: number;
  sha256: string;
}

/** Uma pasta copiada. As pastas entram porque o git deixa de reconhecer o repositório sem algumas vazias. */
export interface TreeCopy {
  dirs: string[];
  files: CopiedFile[];
  /** Atalhos de pasta e arquivo (links), que não são seguidos: podem apontar para fora do projeto. */
  skipped: string[];
}

export interface BackupManifest extends TreeCopy {
  project: { id: string; name: string };
  /** O nome que a pasta do projeto tinha. */
  folder: string;
  createdAt: string;
}

export class InvalidBackup extends Error {}

/** `portal 2026-12-25 14h30`, no horário deste computador. */
export function backupFolderName(folder: string, createdAt: string): string {
  const d = new Date(createdAt);
  const two = (n: number) => String(n).padStart(2, '0');
  return `${folder} ${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}h${two(d.getMinutes())}`;
}

export function manifestText(manifest: BackupManifest): string {
  return JSON.stringify({ formato: 'lintel-copia', versao: 1, ...manifest }, null, 2);
}

/** Lê a ficha, ou lança `InvalidBackup` se ela não for de uma cópia do Lintel. */
export function parseManifest(text: string): BackupManifest {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new InvalidBackup(`O arquivo ${BACKUP_MANIFEST} desta cópia está estragado.`);
  }
  const { formato, versao, project, folder, createdAt, dirs, files, skipped } = (raw ?? {}) as Record<string, unknown>;
  const { id, name } = (project ?? {}) as Record<string, unknown>;
  if (formato !== 'lintel-copia') throw new InvalidBackup('Esta pasta não é uma cópia feita pelo Lintel.');
  if (versao !== 1) throw new InvalidBackup('Esta cópia foi feita por uma versão mais nova do Lintel. Atualize o app.');
  const filled = (v: unknown): v is string => typeof v === 'string' && v !== '';
  const isFile = (f: unknown): f is CopiedFile => {
    const { path, bytes, sha256 } = (f ?? {}) as Record<string, unknown>;
    return filled(path) && typeof bytes === 'number' && filled(sha256);
  };
  if (!filled(id) || !filled(name) || !filled(folder) || !isFolderName(folder) || !filled(createdAt) || !Array.isArray(dirs) || !Array.isArray(files) || !files.every(isFile))
    throw new InvalidBackup(`O arquivo ${BACKUP_MANIFEST} desta cópia está estragado.`);
  return { project: { id, name }, folder, createdAt, dirs: dirs.filter(filled), files, skipped: Array.isArray(skipped) ? skipped.filter(filled) : [] };
}

/** Um nome só, sem subir nem descer de pasta: a restauração usa ele dentro da pasta-raiz. */
function isFolderName(name: string): boolean {
  return !/[\\/:]/.test(name) && !/^\.+$/.test(name);
}

/** Pastas ausentes e arquivos que sumiram, mudaram ou apareceram depois. */
export function backupDifferences(manifest: BackupManifest, copy: TreeCopy): string[] {
  const now = new Map(copy.files.map((f) => [f.path, f.sha256]));
  const before = new Map(manifest.files.map((f) => [f.path, f.sha256]));
  const dirs = new Set(copy.dirs);
  const missing = new Set([...manifest.dirs, '.git/refs', '.git/objects'].filter((path) => !dirs.has(path)));
  const changed = [...new Set([...before.keys(), ...now.keys()])].filter((path) => before.get(path) !== now.get(path));
  return [...missing, ...changed].sort();
}

export function totalBytes(files: readonly { bytes: number }[]): number {
  return files.reduce((sum, f) => sum + f.bytes, 0);
}
