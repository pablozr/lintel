import { z } from 'zod';
import { fileSlug } from './slug';
import { text } from './yaml-source';

/**
 * As regras de dependência das ADRs e os arquivos que as cobram na CI do projeto (ADR-0047). O agente
 * só fornece dados validados; o app escreve a configuração, e quem reprova é o dependency-cruiser.
 */
export interface DependencyRule {
  /** Pasta relativa à raiz do repositório, terminada em `/`. */
  from: string;
  /** Outra pasta (terminada em `/`) ou o nome de um pacote npm. */
  forbidden: string;
  reason: string;
}

/** Nomes próprios do Lintel, para não sobrescrever o que o repositório já tem. */
export const DEPENDENCY_CHECK_FILES = {
  config: '.github/lintel/dependencias.json',
  /** A mesma conferência, resolvendo os pacotes pelo `exports` do package.json. */
  exportsConfig: '.github/lintel/dependencias-exports.json',
  script: '.github/lintel/conferir-dependencias.mjs',
  workflow: '.github/workflows/lintel-dependencias.yml',
} as const;

const DEPENDENCY_CRUISER = '18.9.1';
/** Sem o TypeScript ao lado, o dependency-cruiser ignora os `.ts` e a regra passaria sem conferir nada. */
const TYPESCRIPT = '6.0.2';
const UNRESOLVED = 'lintel-import-nao-resolvido';

const PACKAGE = /^(?:node:)?(?:@[A-Za-z0-9~-][A-Za-z0-9._~-]*\/)?[A-Za-z0-9~-][A-Za-z0-9._~-]*$/;

function folderProblem(value: string): string | null {
  if (value.includes('\\')) return 'use a barra normal (/) no caminho';
  if (/^\/|^[A-Za-z]:/.test(value)) return 'a pasta precisa ser relativa à raiz do repositório';
  // Controle e formato invisível (\p{C}), e o que o Windows não aceita em nome de arquivo.
  if (/[\p{C}\p{Zl}\p{Zp}`:*?"<>]/u.test(value)) return 'a pasta tem um caractere que não vale em caminho';
  for (const part of value.replace(/\/$/, '').split('/')) {
    if (part === '.' || part === '..') return `a pasta não pode ter "${part}"`;
    if (!part.trim()) return 'a pasta tem um trecho vazio';
    if (part !== part.trim() || part.endsWith('.')) return 'um trecho da pasta não pode começar ou terminar em espaço, nem terminar em ponto';
    if (part.toLowerCase() === 'node_modules') return 'não aponte para node_modules: use o nome do pacote';
  }
  return value.endsWith('/') ? null : 'uma pasta termina em "/", como src/db/';
}

const folder = (what: string) =>
  text(what).superRefine((value, ctx) => {
    const problem = folderProblem(value);
    if (problem) ctx.addIssue({ code: 'custom', message: problem });
  });

const target = text('proibido')
  .superRefine((value, ctx) => {
    // Com "/" no fim, "\" ou "." no começo, a intenção era uma pasta: a mensagem é a de pasta.
    const asFolder = /\/$|\\|^[./]|^[A-Za-z]:/.test(value);
    const problem = asFolder ? folderProblem(value) : value.length <= 214 && PACKAGE.test(value) ? null : 'use uma pasta terminada em "/" ou o nome de um pacote npm';
    if (problem) ctx.addIssue({ code: 'custom', message: problem });
  })
  .transform((value) => value.replace(/^node:/, ''));

const RULE = z
  .object(
    {
      origem: folder('origem'),
      proibido: target,
      motivo: text('motivo').max(200, 'o motivo passa de 200 caracteres'),
    },
    'cada regra é um mapa com origem, proibido e motivo',
  )
  .superRefine((rule, ctx) => {
    if (isFolder(rule.proibido) && (rule.proibido.startsWith(rule.origem) || rule.origem.startsWith(rule.proibido)))
      ctx.addIssue({ code: 'custom', path: ['proibido'], message: 'origem e proibido não podem ser a mesma pasta nem uma dentro da outra' });
  });

export const rulesField = z
  .array(RULE, 'regras precisa ser uma lista')
  .nullish()
  .transform((rules): DependencyRule[] => (rules ?? []).map((r) => ({ from: r.origem, forbidden: r.proibido, reason: r.motivo })));

export function repeatedRules(rules: readonly DependencyRule[]): DependencyRule[] {
  const seen = new Set<string>();
  return rules.filter(({ from, forbidden }) => {
    const key = JSON.stringify([from, forbidden]);
    if (seen.has(key)) return true;
    seen.add(key);
    return false;
  });
}

interface RuledAdr {
  number: string;
  title: string;
  state: string;
  rules: readonly DependencyRule[];
}

/** O trecho da ADR em Markdown, para a pessoa aprovar sabendo o que será cobrado. */
export function rulesMarkdown(adr: RuledAdr): string[] {
  if (!adr.rules.length) return [];
  const intro =
    adr.state === 'aceita'
      ? 'O pacote dos devs confere na CI, com o dependency-cruiser (só JavaScript e TypeScript):'
      : adr.state === 'proposta'
        ? 'Só será cobrada na CI quando a ADR for aceita (só JavaScript e TypeScript):'
        : 'Esta ADR foi substituída: a regra não é mais cobrada.';
  return [
    '## Regras de dependência',
    '',
    intro,
    '',
    ...adr.rules.map((r) => `- Arquivos em \`${r.from}\` não podem importar ${isFolder(r.forbidden) ? 'a pasta' : 'o pacote'} \`${r.forbidden}\`. ${clean(r.reason)}`),
    '',
  ];
}

/** Os arquivos do pacote, por caminho; vazio se nenhuma ADR aceita tem regra. */
export function dependencyCheckFiles(adrs: readonly RuledAdr[]): Map<string, string> {
  const forbidden = adrs
    .filter((adr) => adr.state === 'aceita')
    .flatMap((adr) =>
      adr.rules.map((rule, i) => ({
        name: `adr-${adr.number}-${fileSlug(adr.title) || 'adr'}-${i + 1}`,
        comment: `ADR ${adr.number}, "${clean(adr.title)}": ${clean(rule.reason)}`,
        severity: 'error',
        from: { path: folderPattern(rule.from) },
        to: isFolder(rule.forbidden)
          ? { path: folderPattern(rule.forbidden) }
          : // Um arquivo do próprio repositório com o nome do pacote não é o pacote.
            { path: packagePatterns(rule.forbidden), dependencyTypesNot: ['local', 'localmodule'] },
      })),
    );
  if (!forbidden.length) return new Map();
  const unresolved = {
    name: UNRESOLVED,
    comment: 'Este import não foi resolvido. Se for um apelido de caminho, a regra de pasta não o enxerga.',
    severity: 'warn',
    from: { path: [...new Set(forbidden.map((r) => r.from.path))] },
    to: { couldNotResolve: true },
  };
  const config = { forbidden: [...forbidden, unresolved], options: { doNotFollow: { path: 'node_modules' }, tsPreCompilationDeps: true, detectJSDocImports: true } };
  // Ler o `exports` acha o pacote que o `main` não acha, mas perde o que só o `main` acha (um `exports`
  // que aponta para um `dist/` não compilado, um subcaminho fora dele): a conferência roda dos dois jeitos.
  const exportsConfig = {
    extends: `./${DEPENDENCY_CHECK_FILES.config.split('/').at(-1)}`,
    options: { enhancedResolveOptions: { exportsFields: ['exports'], conditionNames: ['import', 'require', 'node', 'types', 'default'] } },
  };
  return new Map([
    [DEPENDENCY_CHECK_FILES.config, `${JSON.stringify(config, null, 2)}\n`],
    [DEPENDENCY_CHECK_FILES.exportsConfig, `${JSON.stringify(exportsConfig, null, 2)}\n`],
    [DEPENDENCY_CHECK_FILES.script, SCRIPT],
    [DEPENDENCY_CHECK_FILES.workflow, WORKFLOW],
  ]);
}

function isFolder(value: string): boolean {
  return value.endsWith('/');
}

/** Uma linha só, sem caractere invisível e sem `::` nem `##[`, que o GitHub Actions lê como comando no log. */
function clean(value: string): string {
  return value
    .replace(/\s+/g, ' ')
    .replace(/\p{C}/gu, '')
    .replace(/:{2,}/g, ':')
    // O espaço separa sem poder formar outro comando.
    .replace(/##\[/g, '## [')
    .trim();
}

/** `$` vira `[$]`: o dependency-cruiser troca `$0` no padrão de destino. */
function escapeRegex(value: string): string {
  return value.replace(/[.*+?^{}()|[\]\\]/g, '\\$&').replace(/\$/g, '[$]');
}

function folderPattern(path: string): string {
  return `^${escapeRegex(path)}`;
}

/**
 * Instalado (com npm ou pnpm), só os tipos, ou não instalado (o caminho resolvido é o próprio nome).
 * `node:sqlite`, `node:test` e `node:sea` só existem com o prefixo, e a ferramenta o mantém.
 */
function packagePatterns(name: string): string[] {
  const types = name.startsWith('@') ? name.slice(1).replace('/', '__') : name;
  return [`(^|/)node_modules/${escapeRegex(name)}/`, `(^|/)node_modules/@types/${escapeRegex(types)}/`, `^(node:)?${escapeRegex(name)}(/|$)`];
}

// O script e o workflow são constantes: nada que o agente escreveu entra neles.
const SCRIPT = [
  '/* eslint-disable */',
  '// Gerado pelo Lintel. Confere as regras de dependência das ADRs (só JavaScript e TypeScript).',
  '// Rode na raiz do repositório: node .github/lintel/conferir-dependencias.mjs [caminho do dependency-cruiser.mjs]',
  "import { spawnSync } from 'node:child_process';",
  "import { existsSync, readFileSync } from 'node:fs';",
  '',
  `const CONFIGS = ['${DEPENDENCY_CHECK_FILES.config}', '${DEPENDENCY_CHECK_FILES.exportsConfig}'];`,
  "const tool = process.argv[2] ?? 'node_modules/dependency-cruiser/bin/dependency-cruiser.mjs';",
  "let tsconfig = existsSync('tsconfig.json') ? ['--ts-config', 'tsconfig.json'] : [];",
  'const cruise = (config, type) =>',
  "  spawnSync(process.execPath, [tool, '--config', config, ...tsconfig, '--output-type', type, '.'], { encoding: 'utf8', maxBuffer: 512 * 1024 * 1024 });",
  '',
  '// Nome de arquivo e de import vêm do código do projeto: nada deles pode virar comando no log do GitHub.',
  "const safe = (text) => String(text ?? '').replace(/(?!\\n)\\p{C}/gu, '').replace(/:{2,}/g, ':').replace(/##\\[/g, '## [');",
  "const annotation = process.env.GITHUB_ACTIONS ? '::warning::' : 'AVISO: ';",
  "const warn = (message) => console.log(annotation + safe(message).replace(/\\s+/g, ' ').replaceAll('%', '%25'));",
  'const print = (config) => {',
  "  const run = cruise(config, 'err-long');",
  '  process.stdout.write(safe(run.stdout));',
  '  process.stderr.write(safe(run.stderr));',
  '};',
  '',
  '// Achar violação ainda dá um relatório: sem relatório, a ferramenta não rodou.',
  'const read = (config) => {',
  '  try {',
  "    const report = JSON.parse(cruise(config, 'json').stdout);",
  '    return report.summary ? report : null;',
  '  } catch {',
  '    return null;',
  '  }',
  '};',
  'let reports = CONFIGS.map(read);',
  'if (tsconfig.length && reports.every((r) => !r)) {',
  '  tsconfig = [];',
  '  reports = CONFIGS.map(read);',
  "  if (reports.every(Boolean)) warn('O tsconfig.json da raiz não pôde ser lido: a conferência rodou sem ele, e os apelidos de caminho dele não foram conferidos.');",
  '}',
  '',
  'const failed = reports.indexOf(null);',
  'if (failed >= 0) {',
  '  print(CONFIGS[failed]);',
  "  console.error('O dependency-cruiser não rodou: as regras não foram conferidas.');",
  '  process.exitCode = 1;',
  '} else {',
  '  // O código de saída da ferramenta é o número de erros, e no Linux 256 erros viram 0: sai sempre com 1.',
  '  process.exitCode = reports.some((r) => r.summary.error > 0) ? 1 : 0;',
  '',
  '  const shown = new Set();',
  '  reports.forEach((report, i) => {',
  "    const errors = report.summary.violations.filter((v) => v.rule.severity === 'error').map((v) => JSON.stringify([v.rule.name, v.from, v.to]));",
  '    if (errors.every((e) => shown.has(e))) return;',
  '    print(CONFIGS[i]);',
  '    for (const e of errors) shown.add(e);',
  '  });',
  '  if (!shown.size) print(CONFIGS[0]);',
  '',
  '  // Só o que nenhuma das duas resoluções achou ficou sem conferir.',
  '  const [missing, ...others] = reports.map(',
  `    (r) => new Set(r.summary.violations.filter((v) => v.rule.name === '${UNRESOLVED}').map((v) => JSON.stringify([v.from, v.to]))),`,
  '  );',
  '  const unresolved = [...missing].filter((m) => others.every((o) => o.has(m)));',
  '  for (const item of unresolved.slice(0, 10)) {',
  '    const [from, to] = JSON.parse(item);',
  '    warn(`o import "${to}" em "${from}" não foi resolvido e a regra não o conferiu.`);',
  '  }',
  '  if (unresolved.length > 10) warn(`${unresolved.length} imports não resolvidos em pastas com regra; só os 10 primeiros aparecem acima.`);',
  '',
  '  // Uma regra sobre uma pasta sem nenhum arquivo passa em silêncio: avisa, para ninguém confiar nela à toa.',
  '  const sources = reports[0].modules.map((m) => m.source);',
  "  for (const rule of JSON.parse(readFileSync(CONFIGS[0], 'utf8')).forbidden) {",
  "    if (rule.severity !== 'error') continue;",
  "    for (const [side, path] of [['origem', rule.from.path], ['destino', rule.to.path]]) {",
  "      if (typeof path !== 'string' || sources.some((s) => new RegExp(path).test(s))) continue;",
  '      warn(`${rule.name}: nenhum arquivo JS/TS na pasta de ${side}; a regra não conferiu nada. ${rule.comment}`);',
  '    }',
  '  }',
  '}',
  '',
].join('\n');

const WORKFLOW = [
  '# Gerado pelo Lintel. Cobra as regras de dependência das ADRs (só JavaScript e TypeScript).',
  'name: Lintel - regras das ADRs',
  '',
  'on: [push, pull_request]',
  '',
  'permissions:',
  '  contents: read',
  '',
  'jobs:',
  '  dependencias:',
  '    runs-on: ubuntu-latest',
  '    steps:',
  '      - uses: actions/checkout@v5',
  '      - uses: actions/setup-node@v5',
  '        with:',
  '          node-version: 24',
  '          package-manager-cache: false',
  '      # Só para resolver apelidos de caminho e tsconfig herdado; a conferência roda mesmo se falhar.',
  '      - name: Instalar as dependências do projeto, se der',
  '        continue-on-error: true',
  '        run: |',
  '          if [ -f package-lock.json ]; then npm ci --ignore-scripts',
  '          elif [ -f pnpm-lock.yaml ]; then corepack enable && pnpm install --frozen-lockfile --ignore-scripts',
  '          elif [ -f yarn.lock ]; then corepack enable && yarn install --frozen-lockfile --ignore-scripts',
  '          fi',
  '      - name: Instalar o dependency-cruiser fora do projeto',
  `        run: npm install --prefix "$RUNNER_TEMP/lintel" --no-audit --no-fund --ignore-scripts dependency-cruiser@${DEPENDENCY_CRUISER} typescript@${TYPESCRIPT}`,
  '      - name: Conferir as regras',
  `        run: node ${DEPENDENCY_CHECK_FILES.script} "$RUNNER_TEMP/lintel/node_modules/dependency-cruiser/bin/dependency-cruiser.mjs"`,
  '',
].join('\n');
