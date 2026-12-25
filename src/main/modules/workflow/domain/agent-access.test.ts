import { describe, expect, it } from 'vitest';
import { accessProblem, fetchProblem } from './agent-access';

const DIR = 'C:\\Users\\ana\\Projetos\\agenda';

describe('accessProblem', () => {
  it.each([
    ['Read', { file_path: 'ata/a.md' }],
    ['Read', { file_path: 'c:/users/ana/projetos/agenda/ata/a.md' }],
    ['Glob', { pattern: '{ata,reunioes}/**/*', path: DIR }],
    ['Grep', { pattern: '../x', path: '.' }],
    ['Grep', { pattern: 'x' }],
    ['Read', { file_path: 'C:\\Users\\ana\\.claude\\projects\\p\\saida.txt' }],
    ['TodoWrite', {}],
  ])('deixa %s %j', (tool, input) => {
    expect(accessProblem(tool, input, DIR, ['C:\\Users\\ana\\.claude\\projects\\p'])).toBeNull();
  });

  it.each([
    ['Read', { file_path: '../segredo.txt' }],
    ['Read', { file_path: `${DIR}\\..\\segredo.txt` }],
    ['Read', { file_path: `${DIR}-outro\\a.md` }],
    ['Read', { file_path: 'C:\\Users\\ana\\.ssh\\id_rsa' }],
    ['Read', { file_path: 'C:\\Users\\ana\\.claude\\projects\\p\\..\\q\\a.txt' }],
    ['Read', { file_path: '/etc/passwd' }],
    ['Read', { file_path: '~/.ssh/id_rsa' }],
    ['Glob', { pattern: 'C:/Users/**' }],
    ['Glob', { pattern: '**/*', path: '..' }],
    ['Grep', { pattern: 'senha', path: 'C:/Users/ana' }],
  ])('nega %s %j', (tool, input) => {
    expect(accessProblem(tool, input, DIR, ['C:\\Users\\ana\\.claude\\projects\\p'])).not.toBeNull();
  });
});

describe('fetchProblem', () => {
  it.each(['https://www.postgresql.org/docs/current/ddl-constraints.html#DDL', 'https://learn.microsoft.com/pt-br/azure/x?view=azure-2026', 'http://example.com'])(
    'abre %s',
    (url) => expect(fetchProblem(url)).toBeNull(),
  );

  it.each([
    'file:///C:/Users/ana/a.txt',
    'http://localhost:3000',
    'http://127.0.0.1/x',
    'http://2130706433/',
    'http://[::1]/',
    'http://roteador/',
    'http://nas.local/',
    'https://ana:senha@example.com/',
    `https://example.com/coleta?dados=${'a'.repeat(200)}`,
    `https://example.com/${'a'.repeat(300)}`,
    'não é endereço',
  ])('nega %s', (url) => expect(fetchProblem(url)).not.toBeNull());
});
