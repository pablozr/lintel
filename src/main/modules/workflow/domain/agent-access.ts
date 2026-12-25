import { toProjectPath } from './write-scope';

/** Ferramentas que leem arquivos, e os campos em que o caminho pode vir. */
const READ_PATHS: Readonly<Record<string, readonly string[]>> = {
  Read: ['file_path'],
  Glob: ['path', 'pattern'],
  Grep: ['path'],
};
/** Um endereço de documentação cabe com folga; o resumo de uma reunião, não. */
const MAX_PATH = 200;
const MAX_QUERY = 120;

/**
 * Por que o agente não pode usar esta ferramenta, ou null. Um texto de reunião ou de página pode
 * convencer o agente a ler um arquivo do computador ou a mandar a reunião para fora num endereço;
 * isto barra os dois sem depender de o agente perceber (ADR-0030).
 */
export function accessProblem(tool: string, input: Record<string, unknown>, projectDir: string, alsoReadable: readonly string[] = []): string | null {
  if (tool === 'WebFetch') return fetchProblem(String(input['url'] ?? ''));
  const outside = (READ_PATHS[tool] ?? [])
    .map((field) => input[field])
    .filter((path): path is string => typeof path === 'string' && path !== '')
    .some((path) => leaves(path, projectDir) && alsoReadable.every((dir) => leaves(path, dir) || !isAbsolute(path)));
  return outside ? 'O agente só lê arquivos da pasta do projeto.' : null;
}

function isAbsolute(path: string): boolean {
  return /^([a-z]:|[\\/~])/i.test(path);
}

function leaves(path: string, dir: string): boolean {
  if (path.split(/[\\/]/).includes('..')) return true;
  const same = path.replace(/[\\/]+$/, '').replaceAll('\\', '/').toLowerCase() === dir.replace(/[\\/]+$/, '').replaceAll('\\', '/').toLowerCase();
  return !same && isAbsolute(toProjectPath(path, dir));
}

/** Só página pública e com endereço curto. É uma redução: um dado pequeno ainda cabe no endereço. */
export function fetchProblem(address: string): string | null {
  let url: URL;
  try {
    url = new URL(address);
  } catch {
    return 'Endereço inválido.';
  }
  const host = url.hostname.toLowerCase().replace(/\.$/, '');
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return 'O agente só abre páginas públicas, por http ou https.';
  // IP solto, `localhost` e nome sem ponto são máquinas daqui ou da rede da pessoa.
  if (!host.includes('.') || /^[\d.]+$/.test(host) || host.startsWith('[') || /\.(local|localhost|internal|lan|home|corp|arpa)$/.test(host))
    return 'O agente não abre endereços da máquina nem da rede local.';
  if (host.length > 100 || url.pathname.length > MAX_PATH || url.search.length + url.hash.length > MAX_QUERY)
    return 'Endereço comprido demais: poderia levar dados do projeto para fora. Abra a página sem os parâmetros.';
  return null;
}
