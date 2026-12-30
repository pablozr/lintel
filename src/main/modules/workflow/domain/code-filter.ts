/**
 * O que do repositório ligado pode ir para o agente (ADR-0049). Função pura: quem lê o disco é o
 * adaptador, por `read`. Entra só o que o git rastreia; nada é cortado sem aparecer em `excluded`.
 */
import { hasSecret, isSecretPath } from './code-secrets';

/** Uma linha de `git ls-files -s`. */
export interface TrackedFile {
  path: string;
  mode: string;
}

export type ExclusionReason =
  | 'segredo'
  | 'conteudo-secreto'
  | 'instrucao'
  | 'nome'
  | 'link'
  | 'submodulo'
  | 'binario'
  | 'gerado'
  | 'grande'
  | 'ausente'
  | 'preso'
  | 'limite';

export interface Exclusion {
  path: string;
  reason: ExclusionReason;
}

export interface CodeFile {
  path: string;
  content: string;
  bytes: number;
}

export interface FilteredCode {
  files: CodeFile[];
  excluded: Exclusion[];
}

export interface CodeLimits {
  fileBytes: number;
  totalBytes: number;
  files: number;
}

export const CODE_LIMITS: CodeLimits = { fileBytes: 200 * 1024, totalBytes: 4 * 1024 * 1024, files: 1500 };

/** `link`: link simbólico ou junção no caminho. `grande`: passou de `maxBytes`. `preso`: não deu para abrir. */
export type ReadTracked = (path: string, maxBytes: number) => Promise<Buffer | 'link' | 'ausente' | 'grande' | 'preso'>;

/** Instruções e configurações que um provedor carregaria como ordem (ADR-0030). */
const AGENT_FOLDERS = new Set(['.claude', '.codex', '.opencode', '.cursor', '.agents', '.gemini', '.windsurf']);
const AGENT_FILES = new Set([
  'claude.md',
  'claude.local.md',
  'agents.md',
  'agents.override.md',
  // O OpenCode também lê este como instrução.
  'context.md',
  'gemini.md',
  '.windsurfrules',
  '.cursorrules',
  '.mcp.json',
  'mcp.json',
  'opencode.json',
  'opencode.jsonc',
  '.gitattributes',
]);

/** Instrução reconhecida pelo caminho, na raiz ou numa subpasta. */
const AGENT_PATH = /(^|\/)\.github\/(copilot-instructions\.md$|instructions\/)/;

const GENERATED_FOLDERS = new Set(['node_modules', 'vendor', 'dist', 'build', 'out', 'target', 'coverage', '__pycache__', '.venv', 'venv', '.next', '.nuxt', '.angular', '.cache', '.gradle', 'obj', 'pods']);
const GENERATED_FILES = new Set(['package-lock.json', 'npm-shrinkwrap.json', 'yarn.lock', 'pnpm-lock.yaml', 'cargo.lock', 'go.sum', 'composer.lock', 'gemfile.lock', 'poetry.lock', 'uv.lock']);
const GENERATED_NAME = /(\.min\.(js|css)|\.map|\.generated\.[a-z]+|\.pb\.go|\.snap)$/;

export async function filterCode(tracked: readonly TrackedFile[], read: ReadTracked, limits: CodeLimits = CODE_LIMITS): Promise<FilteredCode> {
  const files: CodeFile[] = [];
  const excluded: Exclusion[] = [];
  const unique = new Map(tracked.map((file) => [file.path, file]));
  // O mais raso primeiro: README e manifestos ficam quando é preciso cortar.
  const ordered = [...unique.values()].sort((a, b) => depth(a.path) - depth(b.path) || (a.path < b.path ? -1 : 1));
  let total = 0;
  for (const { path, mode } of ordered) {
    const byPath = pathExclusion(path, mode);
    if (byPath) {
      excluded.push({ path, reason: byPath });
      continue;
    }
    if (files.length >= limits.files) {
      excluded.push({ path, reason: 'limite' });
      continue;
    }
    const bytes = await read(path, limits.fileBytes);
    if (typeof bytes === 'string') {
      excluded.push({ path, reason: bytes });
      continue;
    }
    const content = textOf(bytes);
    if (content === null) excluded.push({ path, reason: 'binario' });
    else if (hasSecret(content, path)) excluded.push({ path, reason: 'conteudo-secreto' });
    else if (total + bytes.length > limits.totalBytes) excluded.push({ path, reason: 'limite' });
    else {
      total += bytes.length;
      files.push({ path, content, bytes: bytes.length });
    }
  }
  return { files, excluded };
}

/** O que se decide sem abrir o arquivo. */
function pathExclusion(path: string, mode: string): ExclusionReason | null {
  if (!isSafePath(path)) return 'nome';
  if (mode === '160000') return 'submodulo';
  if (mode === '120000') return 'link';
  const parts = path.toLowerCase().split('/');
  const name = parts.at(-1)!;
  const folders = parts.slice(0, -1);
  if (folders.some((f) => AGENT_FOLDERS.has(f)) || AGENT_FILES.has(name) || AGENT_PATH.test(path.toLowerCase())) return 'instrucao';
  if (isSecretPath(path)) return 'segredo';
  if (folders.some((f) => GENERATED_FOLDERS.has(f)) || GENERATED_FILES.has(name) || GENERATED_NAME.test(name)) return 'gerado';
  return null;
}

/** Relativo, sem `..` nem caractere que o Windows troque por outro (ponto ou espaço no fim viram outro nome). */
function isSafePath(path: string): boolean {
  // eslint-disable-next-line no-control-regex
  if (/[\x00-\x1f\x7f\\:*?"<>|]/.test(path)) return false;
  return path.split('/').every((part) => part !== '' && part !== '..' && part !== '.' && !/[. ]$/.test(part) && part.toLowerCase() !== '.git' && !/^git~\d/i.test(part));
}

/** Null quando não é texto: byte nulo ou UTF-8 inválido. */
function textOf(bytes: Buffer): string | null {
  if (bytes.includes(0)) return null;
  try {
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    return null;
  }
}

const depth = (path: string) => path.split('/').length;
