import { isBuiltin } from 'node:module';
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
  /** As regras, como dados: quem as aplica é o script, sobre o relatório do dependency-cruiser. */
  rules: '.github/lintel/regras.json',
  config: '.github/lintel/dependencias.json',
  /** A mesma conferência, resolvendo os pacotes pelo `exports` do package.json. */
  exportsConfig: '.github/lintel/dependencias-exports.json',
  script: '.github/lintel/conferir-dependencias.mjs',
  workflow: '.github/workflows/lintel-dependencias.yml',
} as const;

const DEPENDENCY_CRUISER = '18.9.1';
/** Sem o TypeScript ao lado, o dependency-cruiser ignora os `.ts` e a regra passaria sem conferir nada. */
const TYPESCRIPT = '6.0.2';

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
  });

/**
 * `node:fs` e `fs` são o mesmo módulo; `node:sqlite` e o pacote `sqlite`, não. O prefixo só fica nos
 * módulos que só existem com ele. O script gerado repete esta linha.
 */
function canonical(spec: string): string {
  return spec.startsWith('node:') && (isBuiltin(spec.slice(5)) || !isBuiltin(spec)) ? spec.slice(5) : spec;
}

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
    const key = JSON.stringify([from, canonical(forbidden)]);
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
  const rules = adrs
    .filter((adr) => adr.state === 'aceita')
    .flatMap((adr) =>
      adr.rules.map((rule, i) => ({
        name: `adr-${adr.number}-${fileSlug(adr.title) || 'adr'}-${i + 1}`,
        comment: `ADR ${adr.number}, "${clean(adr.title)}": ${clean(rule.reason)}`,
        from: rule.from,
        to: rule.forbidden,
      })),
    );
  if (!rules.length) return new Map();
  const config = { options: { doNotFollow: { path: 'node_modules' }, tsPreCompilationDeps: true, detectJSDocImports: true } };
  // Ler o `exports` acha o pacote que o `main` não acha, mas perde o que só o `main` acha (um `exports`
  // que aponta para um `dist/` não compilado, um subcaminho fora dele): a conferência roda dos dois jeitos.
  const exportsConfig = {
    extends: `./${DEPENDENCY_CHECK_FILES.config.split('/').at(-1)}`,
    options: { enhancedResolveOptions: { exportsFields: ['exports'], conditionNames: ['import', 'require', 'node', 'types', 'default'] } },
  };
  const json = (value: unknown) => `${JSON.stringify(value, null, 2)}\n`;
  return new Map([
    [DEPENDENCY_CHECK_FILES.rules, json(rules)],
    [DEPENDENCY_CHECK_FILES.config, json(config)],
    [DEPENDENCY_CHECK_FILES.exportsConfig, json(exportsConfig)],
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

// O script e o workflow são constantes: nada que o agente escreveu entra neles.
const SCRIPT = String.raw`/* eslint-disable */
// Gerado pelo Lintel. Confere as regras de dependência das ADRs (só JavaScript e TypeScript).
// Rode na raiz do repositório: node .github/lintel/conferir-dependencias.mjs [caminho do dependency-cruiser.mjs]
// O dependency-cruiser só lista os imports; quem aplica as regras é este script. Regra de pacote casa
// com o nome escrito no import; regra de pasta, com o arquivo a que o import chega.
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { isBuiltin } from 'node:module';

const RULES = '__RULES__';
const CONFIGS = ['__CONFIG__', '__EXPORTS__'];
const tool = process.argv[2] ?? 'node_modules/dependency-cruiser/bin/dependency-cruiser.mjs';

// Nome de arquivo e de import vêm do código do projeto: nada deles pode virar comando no log do GitHub.
const safe = (text) => String(text ?? '').replace(/(?!\n)\p{C}/gu, '').replace(/:{2,}/g, ':').replace(/##\[/g, '## [');
const line = (text) => safe(text).replace(/\s+/g, ' ');
const annotation = process.env.GITHUB_ACTIONS ? '::warning::' : 'AVISO: ';
const warn = (message) => console.log(annotation + line(message).replaceAll('%', '%25'));

// node:fs e fs são o mesmo módulo; node:sqlite e o pacote sqlite, não.
const canonical = (spec) => (spec.startsWith('node:') && (isBuiltin(spec.slice(5)) || !isBuiltin(spec)) ? spec.slice(5) : spec);

let tsconfig = existsSync('tsconfig.json') ? ['--ts-config', 'tsconfig.json'] : [];
let log = '';
const read = (config) => {
  const run = spawnSync(process.execPath, [tool, '--config', config, ...tsconfig, '--output-type', 'json', '.'], {
    encoding: 'utf8',
    maxBuffer: 512 * 1024 * 1024,
  });
  try {
    const report = JSON.parse(run.stdout);
    if (report.summary && report.modules) return report;
  } catch {}
  log = run.stderr || run.stdout || String(run.error ?? '');
  return null;
};

// Os pacotes que os package.json do repositório declaram ou têm, e os arquivos que a ferramenta não lê.
const declared = new Set();
const templates = [];
const walk = (dir) => {
  for (const entry of readdirSync(dir || '.', { withFileTypes: true })) {
    const path = dir + entry.name;
    if (entry.isDirectory()) {
      if (entry.name !== 'node_modules' && entry.name !== '.git') walk(path + '/');
    } else if (/\.(vue|svelte)$/.test(entry.name)) {
      templates.push(path);
    } else if (entry.name === 'package.json') {
      try {
        const manifest = JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, ''));
        declared.add(manifest.name);
        for (const key of ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies'])
          for (const name of Object.keys(manifest[key] ?? {})) declared.add(name);
      } catch {}
    }
  }
};

function check(reports) {
  walk('');
  const rules = JSON.parse(readFileSync(RULES, 'utf8'));

  // Um import por arquivo e nome. Vale a resolução pelo "exports"; a outra, só quando essa não achou.
  const imports = new Map();
  // A lista traz também o que só foi importado, sem ser lido (.vue, .json): esses vêm com "followable".
  const sources = new Set();
  const reached = new Set();
  for (const report of reports) {
    for (const module of report.modules) {
      if (!module.coreModule && !module.couldNotResolve) reached.add(module.source);
      if (reached.has(module.source) && !('followable' in module)) sources.add(module.source);
      for (const dependency of module.dependencies) {
        const key = JSON.stringify([module.source, dependency.module]);
        if (!imports.has(key) || !dependency.couldNotResolve) imports.set(key, { from: module.source, ...dependency });
      }
    }
  }

  const violations = [];
  const doubts = new Map();
  for (const rule of rules) {
    const folder = rule.to.endsWith('/');
    const name = canonical(rule.to);
    const types = name.startsWith('@') ? name.slice(1).replace('/', '__') : name;
    const named = (spec) => canonical(spec) === name || canonical(spec).startsWith(name + '/');
    for (const [key, { from, module, resolved, couldNotResolve, coreModule }] of imports) {
      if (!from.startsWith(rule.from)) continue;
      const found = !couldNotResolve && !coreModule;
      const installed = found && [name, '@types/' + types].some((p) => ('/' + resolved).includes('/node_modules/' + p + '/'));
      let broken;
      if (folder) {
        broken = found && resolved.startsWith(rule.to);
      } else if (named(module)) {
        // Sem package.json que o declare, um nome que não chega a um pacote pode ser um apelido local.
        broken = coreModule || declared.has(name) || (found && ('/' + resolved).includes('/node_modules/'));
        if (!broken && found) doubts.set(key, 'o import "' + module + '" em "' + from + '" aponta para "' + resolved + '" e nenhum package.json declara "' + name + '": não foi tratado como o pacote.');
      } else {
        broken = installed || (coreModule && named(resolved));
      }
      if (broken) violations.push({ rule, key, from, module, to: found ? resolved : module });
    }
  }

  for (const { rule, from, module, to } of violations) {
    console.log('  error ' + line(rule.name) + ': ' + line(from) + ' → ' + line(to) + (to === module ? '' : ' (import "' + line(module) + '")'));
    console.log('    ' + line(rule.comment));
  }
  console.log(violations.length ? violations.length + ' violação(ões) das regras das ADRs.' : 'Nenhuma violação das regras das ADRs.');
  // O código de saída é 0 ou 1: no Linux, uma contagem de 256 viraria 0.
  process.exitCode = violations.length ? 1 : 0;

  const broken = new Set(violations.map((v) => v.key));
  const unresolved = [...imports]
    .filter(([key, i]) => i.couldNotResolve && !broken.has(key) && rules.some((r) => i.from.startsWith(r.from)))
    .map(([, i]) => i);
  for (const { from, module } of unresolved.slice(0, 10)) warn('o import "' + module + '" em "' + from + '" não foi resolvido e a regra não o conferiu.');
  if (unresolved.length > 10) warn(unresolved.length + ' imports não resolvidos em pastas com regra; só os 10 primeiros aparecem acima.');
  for (const [key, doubt] of doubts) if (!broken.has(key)) warn(doubt);

  const skipped = templates.filter((t) => !sources.has(t) && rules.some((r) => t.startsWith(r.from))).sort();
  if (skipped.length) {
    const more = skipped.length > 10 ? ' e mais ' + (skipped.length - 10) : '';
    warn(skipped.length + ' arquivo(s) .vue ou .svelte em pasta com regra não são conferidos: ' + skipped.slice(0, 10).join(', ') + more + '.');
  }

  // Uma regra sobre uma pasta sem nenhum arquivo passa em silêncio: avisa, para ninguém confiar nela à toa.
  for (const rule of rules) {
    for (const [side, path, files] of [['origem', rule.from, sources], ['destino', rule.to, reached]]) {
      if (!path.endsWith('/') || [...files].some((f) => f.startsWith(path))) continue;
      warn(rule.name + ': nenhum arquivo JS/TS na pasta de ' + side + '; a regra não conferiu nada. ' + rule.comment);
    }
  }
}

let reports = CONFIGS.map(read);
if (tsconfig.length && reports.every((r) => !r)) {
  tsconfig = [];
  reports = CONFIGS.map(read);
  if (reports.every(Boolean)) warn('O tsconfig.json da raiz não pôde ser lido: a conferência rodou sem ele, e os apelidos de caminho dele não foram conferidos.');
}

if (reports.every(Boolean)) {
  check(reports);
} else {
  console.error(safe(log));
  console.error('O dependency-cruiser não rodou: as regras não foram conferidas.');
  process.exitCode = 1;
}
`
  .replace('__RULES__', DEPENDENCY_CHECK_FILES.rules)
  .replace('__CONFIG__', DEPENDENCY_CHECK_FILES.config)
  .replace('__EXPORTS__', DEPENDENCY_CHECK_FILES.exportsConfig);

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
