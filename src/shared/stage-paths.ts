import { STAGES, type StageId, type StageInfo } from './contracts';

export function stageInfo(id: StageId): StageInfo {
  const found = STAGES.find((s) => s.id === id);
  if (!found) throw new Error(`Etapa desconhecida: ${id}`);
  return found;
}

/** Tudo o que é da etapa, a partir da raiz do projeto: a pasta dela e os extras (`adr`, `AGENTS.md`). */
export function stagePaths(id: StageId): string[] {
  const { folder, extras } = stageInfo(id);
  return [folder, ...extras];
}

/**
 * De um documento da etapa (`fase-1.md`, `adr/0001-x.md`) ao arquivo a partir da raiz do projeto: o
 * que é de um extra já parte dela, e o resto fica na pasta da etapa.
 */
export function documentFile(id: StageId, path: string): string {
  const { folder, extras } = stageInfo(id);
  return extras.some((extra) => path === extra || path.startsWith(`${extra}/`)) ? path : `${folder}/${path}`;
}

/** Índice da etapa por caminho a partir da raiz, compartilhado pelos links de todos os documentos. */
export function documentPathsByFile(id: StageId, docs: readonly { path: string }[]): ReadonlyMap<string, string> {
  const paths = new Map<string, string>();
  for (const { path } of docs) {
    const file = documentFile(id, path);
    if (!paths.has(file)) paths.set(file, path);
  }
  return paths;
}

/**
 * O documento da etapa para onde um link de outro documento dela aponta, ou null: de `fase-1.md`,
 * `../adr/0001-x.md` é `adr/0001-x.md`.
 */
export function linkedDocument(id: StageId, from: string, href: string, paths: ReadonlyMap<string, string>): string | null {
  if (/^[a-z][a-z\d+.-]*:|^\/|^#/i.test(href)) return null;
  const target: string[] = documentFile(id, from).split('/').slice(0, -1);
  for (const part of href.replace(/[?#].*$/, '').split('/')) {
    if (part === '..') target.pop();
    else if (part && part !== '.') target.push(part);
  }
  return paths.get(target.join('/')) ?? null;
}
