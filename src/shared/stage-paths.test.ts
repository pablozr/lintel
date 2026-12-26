import { expect, it } from 'vitest';
import { documentFile, documentPathsByFile, stagePaths, linkedDocument } from './stage-paths';

it('acha o arquivo de um documento, na pasta da etapa ou nos extras dela', () => {
  expect(documentFile('ata', 'ata.md')).toBe('ata/ata.md');
  expect(documentFile('roadmap', 'fase-1-base.md')).toBe('roadmap/fase-1-base.md');
  expect(documentFile('roadmap', 'adr/0001-x.md')).toBe('adr/0001-x.md');
  expect(documentFile('roadmap', 'AGENTS.md')).toBe('AGENTS.md');
  expect(documentFile('ata', 'AGENTS.md')).toBe('ata/AGENTS.md');
  expect(stagePaths('roadmap')).toEqual(['roadmap', 'adr', 'AGENTS.md']);
});

it('o link de um documento leva a outro da mesma etapa', () => {
  const docs = ['README.md', 'fase-1-base.md', 'adr/README.md', 'adr/0001-x.md', 'AGENTS.md'];
  const paths = documentPathsByFile('roadmap', docs.map((path) => ({ path })));
  const go = (from: string, href: string) => linkedDocument('roadmap', from, href, paths);
  expect(go('fase-1-base.md', '../adr/0001-x.md')).toBe('adr/0001-x.md');
  expect(go('README.md', 'fase-1-base.md#entra')).toBe('fase-1-base.md');
  expect(go('adr/README.md', '0001-x.md')).toBe('adr/0001-x.md');
  expect(go('fase-1-base.md', '0001-x.md')).toBeNull();
  expect(go('README.md', 'https://exemplo.com/README.md')).toBeNull();
  expect(go('README.md', 'javascript:alert(1)')).toBeNull();
});

it('resolve caminhos duplicados sem repetir a entrada no índice', () => {
  const docs = [{ path: 'adr/0001-x.md' }, { path: 'adr/0001-x.md' }];
  const paths = documentPathsByFile('roadmap', docs);
  expect(paths.size).toBe(1);
  expect(linkedDocument('roadmap', 'README.md', '../adr/0001-x.md?versao=1#titulo', paths)).toBe('adr/0001-x.md');
});
