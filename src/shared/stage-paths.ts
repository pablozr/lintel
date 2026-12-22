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
