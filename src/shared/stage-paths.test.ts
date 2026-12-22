import { expect, it } from 'vitest';
import { documentFile, stagePaths } from './stage-paths';

it('acha o arquivo de um documento, na pasta da etapa ou nos extras dela', () => {
  expect(documentFile('ata', 'ata.md')).toBe('ata/ata.md');
  expect(documentFile('roadmap', 'fase-1-base.md')).toBe('roadmap/fase-1-base.md');
  expect(documentFile('roadmap', 'adr/0001-x.md')).toBe('adr/0001-x.md');
  expect(documentFile('roadmap', 'AGENTS.md')).toBe('AGENTS.md');
  expect(documentFile('ata', 'AGENTS.md')).toBe('ata/AGENTS.md');
  expect(stagePaths('roadmap')).toEqual(['roadmap', 'adr', 'AGENTS.md']);
});
