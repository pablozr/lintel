/**
 * O que do repositório ligado pode ir para o agente (ADR-0049). Função pura: quem lê o disco é o
 * adaptador, por `read`. Entra só o que o git rastreia; nada é cortado sem aparecer em `excluded`.
 */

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

/** `link`: link simbólico ou junção no caminho. `grande`: passou de `maxBytes` e não foi lido. */
export type ReadTracked = (path: string, maxBytes: number) => Promise<Buffer | 'link' | 'ausente' | 'grande'>;

/** Instruções e configurações que um provedor carregaria como ordem (ADR-0030). */
const AGENT_FOLDERS = new Set(['.claude', '.codex', '.opencode', '.cursor', '.agents']);
const AGENT_FILES = new Set([
  'claude.md',
  'claude.local.md',
  'agents.md',
  'agents.override.md',
  // O OpenCode também lê este como instrução.
  'context.md',
  '.cursorrules',
  '.mcp.json',
  'mcp.json',
  'opencode.json',
  'opencode.jsonc',
  '.gitattributes',
]);

const SECRET_FOLDERS = new Set(['.aws', '.ssh', '.gnupg', '.azure', '.kube']);
const SECRET_FILES = new Set([
  '.npmrc',
  '.netrc',
  '_netrc',
  '.pypirc',
  '.git-credentials',
  '.htpasswd',
  '.pgpass',
  '.dockercfg',
  '.yarnrc',
  '.yarnrc.yml',
  'auth.json',
  'local.settings.json',
  'google-services.json',
  'googleservice-info.plist',
  'master.key',
  'terraform.rc',
  '.terraformrc',
]);
const ENV_SAMPLE = /^\.env\.(example|sample|template)$/;
const SECRET_NAME = [
  /^\.env(\..*)?$/,
  /\.env$/,
  /\.(pem|key|pfx|p12|p8|crt|cer|der|jks|keystore|ppk|kdbx|asc|gpg|ovpn|mobileprovision|secret)$/,
  /^id_(rsa|dsa|ecdsa|ed25519)/,
  /\.(tfstate|tfvars)(\..*)?$/,
  // Sem extensão de código: `CredentialsService.ts` é código; `credentials.json`, não.
  /^\.?(credentials?|secrets?)([_-][\w-]+)*(\.(local|prod|production|dev|development|staging|test))?(\.(json|ya?ml|ini|xml|txt|properties|toml|conf|cfg))?$/,
  /service[-_]?account.*\.json$/,
  /firebase-adminsdk.*\.json$/,
];

const GENERATED_FOLDERS = new Set(['node_modules', 'vendor', 'dist', 'build', 'out', 'target', 'coverage', '__pycache__', '.venv', 'venv', '.next', '.nuxt', '.angular', '.cache', '.gradle', 'obj', 'pods']);
const GENERATED_FILES = new Set(['package-lock.json', 'npm-shrinkwrap.json', 'yarn.lock', 'pnpm-lock.yaml', 'cargo.lock', 'go.sum', 'composer.lock', 'gemfile.lock', 'poetry.lock', 'uv.lock']);
const GENERATED_NAME = /(\.min\.(js|css)|\.map|\.generated\.[a-z]+|\.pb\.go|\.snap)$/;

const SECRET_CONTENT = [
  /-----BEGIN [A-Z0-9 ]*PRIVATE KEY( BLOCK)?-----/,
  /\b(AKIA|ASIA)[0-9A-Z]{16}\b/,
  /\bgh[pousr]_[A-Za-z0-9]{36,}/,
  /\bgithub_pat_[A-Za-z0-9_]{50,}/,
  /\bglpat-[A-Za-z0-9_-]{20,}/,
  /\bxox[abposr]-[A-Za-z0-9-]{10,}/,
  /\bAIza[0-9A-Za-z_-]{35}/,
  /\bsk-(ant-|proj-|svcacct-)[A-Za-z0-9_-]{20,}/,
  /\bsk-[A-Za-z0-9]{32,}/,
  /\b(sk|rk)_live_[0-9A-Za-z]{20,}/,
  /\bnpm_[A-Za-z0-9]{36}/,
  /\bSG\.[\w-]{22}\.[\w-]{43}/,
  /\beyJ[\w-]{10,}\.eyJ[\w-]{10,}\.[\w-]{10,}/,
  /AccountKey=[A-Za-z0-9+/]{40,}={0,2}/,
  // Senha na URL de um servidor que não é o da própria máquina.
  /\b(postgres(ql)?|mysql|mariadb|mongodb(\+srv)?|rediss?|amqps?|https?|ftp):\/\/[^\s/:@'"]+:(?![$<{*])[^\s/@'"]{3,}@(?!(localhost|127\.|0\.0\.0\.0|db[:/]|host[:/]|example\.))/i,
];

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
    else if (SECRET_CONTENT.some((pattern) => pattern.test(content))) excluded.push({ path, reason: 'conteudo-secreto' });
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
  if (folders.some((f) => AGENT_FOLDERS.has(f)) || AGENT_FILES.has(name)) return 'instrucao';
  const secret = !ENV_SAMPLE.test(name) && (SECRET_FILES.has(name) || SECRET_NAME.some((pattern) => pattern.test(name)));
  if (secret || folders.some((f) => SECRET_FOLDERS.has(f)) || path.toLowerCase().endsWith('.docker/config.json')) return 'segredo';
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
