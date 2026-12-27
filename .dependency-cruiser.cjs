// Regras da ADR-0004. Os caminhos aceitam um prefixo para valerem também nas fixtures de teste.
const modules = '(?:^|/)src/main/modules/';

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'domain-e-usecases-sem-infra',
      comment: 'domain e usecases só usam ports: nada de Electron, SDKs de agente, SQLite, git, fs ou child_process (ADR-0004, regra 1).',
      severity: 'error',
      from: { path: `${modules}[^/]+/(domain|usecases)/` },
      to: {
        path: [
          '(^|/)node_modules/(electron|better-sqlite3|simple-git|sherpa-onnx[^/]*|onnxruntime-node|@anthropic-ai|@openai|@opencode)/',
          '^(node:)?(fs|fs/promises|child_process|sqlite)$',
        ],
      },
    },
    {
      name: 'modulo-so-pelo-index',
      comment: 'Um módulo importa outro só pelo index.ts dele (ADR-0004, regra 2).',
      severity: 'error',
      from: { path: `${modules}([^/]+)/` },
      to: {
        path: `${modules}[^/]+/`,
        pathNot: [`${modules}$1/`, `${modules}[^/]+/index[.]ts$`],
      },
    },
    {
      name: 'renderer-isolado',
      comment: 'O renderer fala com o main só por window.api, tipado em src/shared/contracts (ADR-0003).',
      severity: 'error',
      from: { path: '(?:^|/)src/renderer/' },
      to: { path: '(?:^|/)src/(main|preload)/' },
    },
    {
      name: 'shared-sem-dependencias',
      comment: 'src/shared só tem tipos, constantes e funções puras usados pelos dois lados.',
      severity: 'error',
      from: { path: '(?:^|/)src/shared/' },
      to: { path: ['(?:^|/)src/(main|preload|renderer)/', '(^|/)node_modules/electron/'] },
    },
    {
      name: 'sem-ciclos',
      severity: 'error',
      from: {},
      to: { circular: true },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    exclude: { path: '[.]test[.]ts$' },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: 'tsconfig.main.json' },
    enhancedResolveOptions: { exportsFields: ['exports'], conditionNames: ['import', 'require', 'node', 'default'] },
  },
};
