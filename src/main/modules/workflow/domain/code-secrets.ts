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
  /\bGOCSPX-[\w-]{20}/,
  /\bhf_[A-Za-z0-9]{30}/,
  /\bshp(at|ss|ca|pa)_[a-fA-F0-9]{32}/,
  /\bwhsec_[A-Za-z0-9+/]{24}/,
  /\bsbp_[a-f0-9]{40}/,
  /\bdop_v1_[a-f0-9]{64}/,
  // Token de bot do Telegram.
  /\b\d{8,10}:[\w-]{35}(?![\w-])/,
  // Token fixo num cabeçalho; `Bearer ${token}` e `Bearer <token>` não casam.
  /\bBearer[ \t]{1,4}(?=[\w.~+/-]{0,64}\d)[\w.~+/=-]{20}/,
];

/**
 * A regra geral: um nome sensível, em português ou inglês, seguido de uma atribuição. O nome é achado
 * uma vez e cada sintaxe é conferida a partir do fim dele, com alcance limitado.
 */
const NAME =
  /pass(?:word|wd|phrase)?|pwd|senha|client[_-]?secret|secret(?:[_-]?access)?(?:[_-]?key)?|api[_-]?key|access[_-]?(?:key|token)|auth[_-]?token|token|private[_-]?key|chave[_-]?(?:de[_-]?)?(?:api|secreta|privada)/gi;

/** O resto do nome: `senhaBanco`, `SECRET_KEY_BASE`, `password2`. */
const REST = '(?:[_-]?(?:banco|db|admin|root|prod|base|key)){0,2}\\d{0,2}';
const after = (source: string) => new RegExp(REST + source, 'iy');

const VALUE = `["'\`]([^"'\`\\s]{4,200})["'\`]`;
/** `senha = "…"`, `"senha": "…"`, `config['senha'] = "…"`, `const senha: string = "…"`. */
const QUOTED = after(
  `["']?\\]?(?:\\??[ \\t]{0,8}:[ \\t]{0,8}[a-z_][\\w.<>|\\[\\] ]{0,40}?(?==)|[ \\t]{1,4}string)?[ \\t]{0,8}(?::=|=>|:|=)[ \\t]{0,8}${VALUE}`,
);
/** `define('DB_PASSWORD', '…')`; fora de uma chamada, são listas de nomes. */
const PAIR = after(`["'][ \\t]{0,8},\\s{0,8}${VALUE}`);
/** `<add key="Password" value="…"/>`. */
const ATTRIBUTE = after(`["']\\s{1,8}value[ \\t]{0,8}=[ \\t]{0,8}${VALUE}`);
/** `<password>…</password>`. */
const ELEMENT = after(`>[ \\t]{0,8}([^<\\s"']{3,200})[ \\t]{0,8}</`);
/** `SENHA=valor` e `senha: valor` sem aspas, até o fim da linha ou um comentário. */
const BARE = after(
  `[ \\t]{0,8}[:=][ \\t]{0,8}([^\\s"'\`;,()\\[\\]{}]{3,200})(?=[ \\t]{0,8}(?:\\r?\\n|$)|[ \\t]{1,8}(?:#|//|;))`,
);
/** `ENV DB_PASSWORD valor`, a forma sem `=` do Dockerfile. */
const DOCKER = after(`[ \\t]{1,8}([^\\s"'=]{3,200})[ \\t]{0,8}(?=\\r?\\n|$)`);
/** O valor reserva: `process.env.JWT_SECRET || "…"`, `?? "…"`, `or "…"`. */
const FALLBACK = after(`["'\`]?[\\])]?!?[ \\t]{0,8}(?:\\|\\||\\?\\?|or[ \\t])[ \\t]{0,8}${VALUE}`);
/** `name: DB_PASSWORD` seguido de `value: …`, como no Kubernetes e em definições de tarefa. */
const SIBLING = after(`["']?(?:[ \\t]{1,8}#[^\\n]{0,200})?[ \\t]{0,8},?\\s{0,40}["']?value["']?[ \\t]{0,8}:[ \\t]{0,8}["']?([^\\s"',}#]{3,200})`);
/** O mesmo par com `=`, como no Terraform: o valor precisa estar entre aspas. */
const SIBLING_EQUALS = after(`["']?[ \\t]{0,8},?\\s{0,40}value[ \\t]{0,8}=[ \\t]{0,8}${VALUE}`);
const NAMED = /name["']?[ \t]{0,8}[:=][ \t]{0,8}["']?[\w.-]{0,60}$/i;
/** `setPassword("…")`, `.password("…")`. */
const SETTER = after(`[ \\t]{0,8}\\([ \\t]{0,8}${VALUE}`);
const SETTER_HEAD = /(?:\.|(?:^|[^a-z])(?:set|with)_?)\w{0,40}$/i;
/** `- "POSTGRES_PASSWORD=…"`: o item inteiro de uma lista entre aspas. */
const ITEM = after(`=([^\\s"'\`]{3,200})["']`);
const ITEM_HEAD = /(?:^[ \t]{0,40}(?:-[ \t]{1,4})?|[[,][ \t]{0,8})["'][\w.]{0,60}$/;
/** Senha escrita num comando SQL: `IDENTIFIED BY '…'`, `WITH PASSWORD '…'`. */
const SQL = /\b(?:identified[ \t]{1,8}(?:with[ \t]{1,8}\w{1,30}[ \t]{1,8})?by(?:[ \t]{1,8}password)?|with[ \t]{1,8}(?:login[ \t]{1,8})?(?:encrypted[ \t]{1,8})?password|(?:create|alter)\s{1,40}(?:user|role)\s{1,40}(?:[^\s;]{1,60}\s{1,40}){1,14}password)\s{1,40}e?'([^'\n]{3,200})'/gi;
/** No GitHub Actions, `id-token: write` é uma permissão. */
const PERMISSION = /[ \t]{0,8}:[ \t]{0,8}(?:read|write|none)(?=[ \t]{0,40}(?:\r?\n|$)|[ \t]{1,40}#)/iy;
/** O que pode vir antes do nome numa linha de configuração. */
const LINE_HEAD = /^[ \t-]{0,40}(?:(?:export|env|arg|set)[ \t]{1,4})?[\w.-]{0,60}$/i;
const CALL_HEAD = /\([ \t]{0,8}["'`][\w.-]{0,60}$/;
const HEAD = 128;

/** `Password=…;` de string de conexão (.NET, ODBC). */
const CONNECTION = /(?:[;"'][ \t]{0,8}(?:password|pwd)|;[ \t]{0,8}senha)[ \t]{0,8}=[ \t]{0,8}([^;"'\s][^;"'\n]{0,200})[;"']/gi;

/** Nestes arquivos o valor sem aspas é o próprio dado, não nome de variável. */
const SETTINGS = /(\.(ya?ml|properties|ini|conf|cfg|toml|env)|(^|\/)[^./]+)$/i;

const PLACEHOLDER =
  /^([$<{%*/#]|(change[-_]?me|troque[-_]?me|example|exemplo|placeholder|dummy|todo|x{3,}|none|null|nil|true|false|undefined|string|str|number|boolean|text|password|senha|required|optional)$|(your|sua|seu)[-_])/i;
/** Rótulo ou nome de campo: `'Senha'`, `'current-password'`, `'auth_token'`. */
const LABEL = /^([a-z]{1,20}[-_])?(password|senha|pass|token|secret|key):?$/i;
const MEMBER = /^[A-Za-z_$][\w$]{0,60}\./;

const SYMBOL = /[0-9!@#$%^&*+=~]/;
/** Tem cara de valor gerado ou de senha, e não de palavra. */
const looksSecret = (value: string) => SYMBOL.test(value) || value.length >= 16;

/** O `\n` escrito no fim de um texto não faz parte do valor. */
const withoutBreak = (value: string) => value.replace(/(\\[rn]){1,4}$/, '');

const isItemValue = (value: string, settings: boolean) => value.length >= 3 && (settings || looksSecret(value));

const literal = (value: string) => !PLACEHOLDER.test(value) && !LABEL.test(value);

/**
 * O valor reserva dentro de `${…}`: `${VAR:-x}`, `${VAR:=x}`, `${VAR-x}` e `${VAR=x}` no shell e no compose, `${var:x}` no Spring.
 * O `-` ou o `=` sozinho só vale depois de nome em maiúsculas: `${app.jwt-secret-key}` não traz reserva.
 */
const RESERVE =
  /\$\{([\w.-]{1,80}?)(?::[-=]|(?<=\$\{[A-Z_][A-Z0-9_]{0,79})[-=]|:(?![-?+=]))["']?([^}\s"'$][^}\s"']{0,199})["']?\}/g;
/** O nome da variável ou o da chave que recebe o `${…}` é sensível. */
const SENSITIVE_VARIABLE = new RegExp(`(?<!com|by)(?:${NAME.source})(?!port)`, 'i');
const SENSITIVE_KEY = new RegExp(`(?:${NAME.source})${REST}["']?[ \\t]{0,8}[:=][ \\t]{0,8}["']?$`, 'i');

/**
 * Contagem ou validade, e não o segredo: `MAX_TOKENS`, `JWT_TOKEN_EXPIRATION`, `PASSWORD_MIN_LENGTH`.
 * Só vale com um número de até 12 dígitos ou uma duração: `${DB_PASSWORD:-123456}` continua fora.
 */
const MEASURE_NAME =
  /(?:(?:^|[_.-])(?:max|min|num)[\w.-]{0,40}tokens|(?:expir(?:y|es|ation)|ttl|lifetime|validity|duration|max[_.-]?age|timeout|limit|length)(?:[_.-]?(?:in|time|ms|millis|sec|seconds|minutes|hours|days)){0,2})$/i;
const MEASURE = /^\d{1,12}(?:ms|[smhd])?$/i;

export function hasSecret(content: string, path: string): boolean {
  if (KNOWN.some((pattern) => pattern.test(content))) return true;
  for (const match of content.matchAll(CONNECTION)) if (literal(match[1]!)) return true;
  // Num `.sql` o comando é para valer; fora dele, um texto em inglês pode ter a mesma cara.
  for (const match of content.matchAll(SQL)) if (literal(match[1]!) && (/\.sql$/i.test(path) || looksSecret(match[1]!))) return true;
  const settings = SETTINGS.test(path);
  for (const match of content.matchAll(RESERVE)) {
    const [, variable, value] = match as unknown as [string, string, string];
    const key = content.slice(Math.max(0, match.index - HEAD), match.index);
    const sensitive = SENSITIVE_VARIABLE.test(variable) && !(MEASURE_NAME.test(variable) && MEASURE.test(value));
    if (!sensitive && !SENSITIVE_KEY.test(key)) continue;
    if (literal(value) && isItemValue(value, settings)) return true;
  }
  for (const match of content.matchAll(NAME)) if (assigned(content, match.index, match[0], settings)) return true;
  return false;
}

/** O nome em `at` recebe um valor escrito ali mesmo? */
function assigned(content: string, at: number, name: string, settings: boolean): boolean {
  // `pass` sozinho só conta como palavra inteira (`DB_PASS`, `dbPass`), não em `compass` ou `bypass`.
  if (name.toLowerCase() === 'pass' && /[a-z]/i.test(content[at - 1] ?? '') && !(name[0] === 'P' && /[a-z]/.test(content[at - 1]!)))
    return false;
  const end = at + name.length;
  const found = (pattern: RegExp) => {
    pattern.lastIndex = end;
    return pattern.exec(content);
  };
  const accepts = (pattern: RegExp, accept: (value: string) => boolean) => {
    const value = found(pattern)?.[1];
    return value !== undefined && literal(value) && accept(value);
  };
  if ([QUOTED, ATTRIBUTE, ELEMENT, FALLBACK].some((pattern) => accepts(pattern, looksSecret))) return true;

  const before = content.slice(Math.max(0, at - HEAD), at);
  PERMISSION.lastIndex = end;
  if (before.toLowerCase().endsWith('id-') && PERMISSION.test(content)) return false;
  if (NAMED.test(before) && (accepts(SIBLING, (value) => settings || looksSecret(value)) || accepts(SIBLING_EQUALS, looksSecret))) return true;
  if (SETTER_HEAD.test(before) && accepts(SETTER, looksSecret)) return true;
  if (ITEM_HEAD.test(before.slice(before.lastIndexOf('\n') + 1)) && accepts(ITEM, (value) => isItemValue(withoutBreak(value), settings))) return true;
  // Entre vírgulas também há nomes de campo (`get('password', 'email')`): só o comprimento não basta.
  if (CALL_HEAD.test(before) && accepts(PAIR, (value) => SYMBOL.test(value))) return true;
  const line = before.slice(before.lastIndexOf('\n') + 1);
  if (line.length === HEAD || !LINE_HEAD.test(line)) return false;
  if (/^[ \t]{0,8}env[ \t]/i.test(line) && accepts(DOCKER, () => true)) return true;
  // `DB_PASS=valor`, em maiúsculas e sem espaço, é variável de ambiente em qualquer arquivo.
  const variable = /^[A-Z0-9_]*=/.test(found(BARE)?.[0] ?? '') && name === name.toUpperCase();
  return accepts(BARE, (value) => settings || (!MEMBER.test(value) && (variable || looksSecret(value))));
}
