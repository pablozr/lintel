import type { StageId } from '../../../../shared/contracts';
import { CURRENT_STATE_FOLDER, CURRENT_STATE_SKILL } from '../../../../shared/current-state';

/**
 * Onde cada etapa pode escrever, relativo à pasta do projeto (ADR-0020).
 * Termina em `/` = a pasta inteira; sem a barra = só aquele arquivo.
 */
export const WRITE_SCOPES: Record<StageId, readonly string[]> = {
  reunioes: ['reunioes/'],
  ata: ['ata/'],
  requisitos: ['requisitos/'],
  arquitetura: ['arquitetura/'],
  roadmap: ['roadmap/', 'adr/', 'AGENTS.md'],
};

/** A skill do estado atual roda na Arquitetura, mas só escreve na pasta dele (ADR-0049). */
export function runScope(stage: StageId, skill: string): readonly string[] {
  return skill === CURRENT_STATE_SKILL ? [`${CURRENT_STATE_FOLDER}/`] : WRITE_SCOPES[stage];
}

/** Pastas que os provedores criam para si no projeto. Ficam fora do git só nesta máquina. */
export const PROVIDER_FOLDERS = ['.claude/', '.codex/', '.opencode/', '.agents/'] as const;

/** O que uma etapa produz. Só isto atravessa entre o projeto e a cópia quando o git ignora: nunca um `.env` ou uma dependência. */
export function isDocument(path: string): boolean {
  return /\.(md|ya?ml|json|mmd)$/i.test(path) && !/(^|\/)node_modules\//i.test(path);
}

/** Caminho relativo com `/`, sem `./` no começo. */
export function normalizePath(path: string): string {
  return path.replaceAll('\\', '/').replace(/^(\.\/)+/, '');
}

/** Um caminho que o provedor deu (absoluto ou relativo) como caminho relativo ao projeto. */
export function toProjectPath(path: string, projectDir: string): string {
  const normalized = normalizePath(path);
  const root = normalizePath(projectDir).replace(/\/+$/, '') + '/';
  // No Windows a caixa das letras não muda o caminho.
  return normalized.toLowerCase().startsWith(root.toLowerCase()) ? normalized.slice(root.length) : normalized;
}

export function isInScope(path: string, scope: readonly string[]): boolean {
  const normalized = normalizePath(path);
  if (normalized.split('/').includes('..')) return false;
  return scope.some((entry) => (entry.endsWith('/') ? normalized.startsWith(entry) : normalized === entry));
}

export function splitByScope(paths: readonly string[], scope: readonly string[]) {
  const inside: string[] = [];
  const outside: string[] = [];
  for (const path of paths) (isInScope(path, scope) ? inside : outside).push(normalizePath(path));
  return { inside, outside };
}
