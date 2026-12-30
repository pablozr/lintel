/**
 * O que é segredo no repositório ligado, pelo nome e pelo conteúdo (ADR-0049). Na dúvida, fica fora:
 * a pessoa vê a lista. Sem quantificador aninhado e com repetição limitada: o filtro roda no processo
 * principal sobre texto e nome que ninguém escolheu.
 */

const SECRET_FOLDERS = new Set(['.aws', '.ssh', '.gnupg', '.azure', '.kube']);
/** Pastas em que só o código entra. */
const VAULT_FOLDERS = new Set(['secrets', '.secrets', 'secret', 'credentials', '.credentials']);
const SECRET_FILES = new Set([
  '.npmrc', '.netrc', '_netrc', '.pypirc', '.git-credentials', '.htpasswd', '.pgpass', '.dockercfg', '.yarnrc', '.yarnrc.yml', '.flaskenv', '.dev.vars',
  '.vault-token', '.s3cfg', '.boto', '.my.cnf', 'auth.json', 'token.json', 'local.settings.json', 'google-services.json', 'googleservice-info.plist',
  'master.key', 'terraform.rc', '.terraformrc',
]);
const SECRET_PATHS = ['.docker/config.json', '.m2/settings.xml'];
const ENV_SAMPLE = /^\.env\.(example|sample|template)$/;
const SECRET_NAME = [
  /^env[._-](local|prod|production|dev|development|staging|test|qa|secret)$/,
  /\.env$/,
  /\.(pem|key|pfx|p12|p8|crt|cer|der|jks|keystore|ppk|kdbx|asc|gpg|ovpn|mobileprovision|secret)$/,
  /^id_(rsa|dsa|ecdsa|ed25519)/,
  /\.(tfstate|tfvars)(\.|$)/,
  /service[-_]?account.*\.json$/,
  /firebase-adminsdk.*\.json$/,
];
const SENSITIVE_WORD = /secret|credential|password|passwd|kubeconfig/;
/** `CredentialsService.ts` é código; `credentials.json`, `db_password.txt` e `secrets` não são. */
const CODE = /\.(ts|tsx|js|jsx|mjs|cjs|py|go|rs|java|kt|cs|rb|php|swift|scala|c|h|cpp|hpp|vue|svelte|html|css|scss|less|md)$/;

export function isSecretPath(path: string): boolean {
  const lower = path.toLowerCase();
  const parts = lower.split('/');
  const name = parts.at(-1)!;
  const folders = parts.slice(0, -1);
  if (folders.some((f) => SECRET_FOLDERS.has(f) || f.startsWith('.env'))) return true;
  if (SECRET_PATHS.some((end) => lower === end || lower.endsWith(`/${end}`))) return true;
  if (ENV_SAMPLE.test(name)) return false;
  if (name.startsWith('.env') || SECRET_FILES.has(name) || SECRET_NAME.some((pattern) => pattern.test(name))) return true;
  return !CODE.test(name) && (SENSITIVE_WORD.test(name) || folders.some((f) => VAULT_FOLDERS.has(f)));
}

/** Formatos conhecidos. Basta o começo do token: repetição sem teto no fim não muda a resposta. */
const KNOWN = [
  /-----BEGIN [A-Z0-9 ]{0,40}PRIVATE KEY( BLOCK)?-----/,
  /\b(AKIA|ASIA)[0-9A-Z]{16}\b/,
  /\bgh[pousr]_[A-Za-z0-9]{36}/,
  /\bgithub_pat_[A-Za-z0-9_]{50}/,
  /\bglpat-[A-Za-z0-9_-]{20}/,
  /\bxox[abposr]-[A-Za-z0-9-]{10}/,
  /\bAIza[0-9A-Za-z_-]{35}/,
  /\bsk-(ant-|proj-|svcacct-)[A-Za-z0-9_-]{20}/,
  /\bsk-[A-Za-z0-9]{32}/,
  /\b(sk|rk)_live_[0-9A-Za-z]{20}/,
  /\bnpm_[A-Za-z0-9]{36}/,
  /\bSG\.[\w-]{22}\.[\w-]{43}/,
  /\beyJ[\w-]{10,512}\.eyJ[\w-]{10}/,
  /AccountKey=[A-Za-z0-9+/]{40}/,
  /hooks\.slack\.com\/(services|workflows|triggers)\/[\w/-]{20}/i,
  /discord(app)?\.com\/api\/webhooks\/\d{1,30}\/[\w-]{20}/i,
  // Senha na URL de um servidor que não é o da própria máquina; o usuário pode faltar (`redis://:senha@`).
  /\b(postgres(ql)?|mysql|mariadb|mongodb(\+srv)?|rediss?|amqps?|https?|ftps?|smtps?|mssql|sqlserver):\/\/[^\s/:@'"]{0,128}:(?![$<{*])[^\s/@'"]{3,256}@(?!(localhost|127\.|0\.0\.0\.0|db[:/]|host[:/]|example\.))/i,
  // Token sozinho no lugar do usuário.
  /\bhttps?:\/\/(?!git@)[\w-]{16,256}@/i,
];

const WORD = '(?:password|passwd|pwd|secret[_-]?access[_-]?key|secret[_-]?key|client[_-]?secret|secret|api[_-]?key|access[_-]?key|access[_-]?token|auth[_-]?token|token|private[_-]?key)';

/** `senha: "…"` em código ou JSON: o valor é um literal entre aspas. */
const QUOTED = new RegExp(`${WORD}["']?[ \\t]{0,8}(?::=|=>|:|=)[ \\t]{0,8}["'\`]([^"'\`\\s]{4,200})["'\`]`, 'gi');
/** `SENHA=valor` e `senha: valor`, a linha inteira, sem aspas. */
const LINE = new RegExp(`^[ \\t-]{0,40}(?:export[ \\t]{1,4})?[\\w.-]{0,60}?${WORD}[ \\t]{0,8}[:=][ \\t]{0,8}([^\\s"'\`;,()\\[\\]{}]{3,200})[ \\t\\r]{0,8}$`, 'gim');
/** Variável de ambiente em maiúsculas, como em `.env`, `run.sh` e compose. */
const ASSIGNED = /^[ \t-]{0,40}(?:export[ \t]{1,4})?[A-Z0-9_]{0,60}(?:PASSWORD|PASSWD|SECRET|SECRET_KEY|ACCESS_KEY|API_KEY|APIKEY|TOKEN)=([^\s"'`;,()[\]{}]{3,200})[ \t\r]{0,8}$/gm;
/** `Password=…;` de string de conexão (.NET, ODBC). */
const CONNECTION = /[;"'][ \t]{0,8}(?:password|pwd)[ \t]{0,8}=[ \t]{0,8}([^;"'\s][^;"'\n]{0,200})[;"']/gi;

/** Nestes arquivos o valor sem aspas é o próprio dado, não nome de variável. */
const SETTINGS = /(\.(ya?ml|properties|ini|conf|cfg|toml|env)|(^|\/)[^./]+)$/i;

const PLACEHOLDER = /^([$<{%*/#]|(change[-_]?me|example|placeholder|dummy|todo|x{3,}|none|null|nil|true|false|undefined|string|text|password|required|optional)$|your[-_])/i;
/** Rótulo ou nome de campo: `'Senha'`, `'current-password'`, `'auth_token'`. */
const LABEL = /^([a-z]{1,20}[-_])?(password|senha|token|secret|key)$/i;
const MEMBER = /^[A-Za-z_$][\w$]{0,60}\./;

/** Tem cara de valor gerado ou de senha, e não de palavra. */
const looksSecret = (value: string) => /[0-9!@#$%^&*+=~]/.test(value) || value.length >= 16;

const literal = (value: string) => !PLACEHOLDER.test(value) && !LABEL.test(value);

export function hasSecret(content: string, path: string): boolean {
  if (KNOWN.some((pattern) => pattern.test(content))) return true;
  const settings = SETTINGS.test(path);
  const some = (pattern: RegExp, accept: (value: string) => boolean) => {
    for (const match of content.matchAll(pattern)) if (literal(match[1]!) && accept(match[1]!)) return true;
    return false;
  };
  return (
    some(QUOTED, looksSecret) ||
    some(LINE, (value) => settings || (looksSecret(value) && !MEMBER.test(value))) ||
    some(ASSIGNED, (value) => !MEMBER.test(value)) ||
    some(CONNECTION, () => true)
  );
}
