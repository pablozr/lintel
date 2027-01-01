import { describe, expect, it } from 'vitest';
import type { ArtifactsDeps } from '../ports';
import { exportDiagram } from './export-diagram';
import { saveConstitution } from './save-constitution';

function deps() {
  const log: string[] = [];
  const disk = new Map<string, string>();
  const committed = new Map<string, string>();
  const value: ArtifactsDeps = {
    files: {
      assertPlainFolder: async () => undefined,
      readBytes: async () => null,
      writeBytes: async () => undefined,
      read: async (_dir, path) => disk.get(path) ?? null,
      write: async (_dir, path, text) => void disk.set(path, text),
      list: async () => [],
      remove: async () => undefined,
      meetingSegments: async () => new Map(),
    },
    stages: { dir: async () => 'C:/p', stage: async () => ({ dir: 'C:/p', projectName: 'Portal <X>', versions: [{ hash: 'h', date: '', message: '' }] }) },
    printer: { print: async (html) => (log.push(html), new Uint8Array([37])) },
    pdf: { choose: async (name) => name, write: async (path, bytes) => void log.push(`${path}:${bytes.length}`) },
    zip: () => new Uint8Array(),
    commits: {
      tracked: async () => [],
      ignored: async () => [],
      // Como o git: sem mudança desde o último, não há commit.
      commit: async (_dir, paths, message) => {
        if (paths.every((path) => committed.get(path) === disk.get(path))) return;
        for (const path of paths) committed.set(path, disk.get(path)!);
        log.push(`${message}|${paths.join()}`);
      },
      read: async () => null,
    },
    issues: {} as ArtifactsDeps['issues'],
    images: { choose: async () => null },
    agentActive: () => false,
    clock: { now: () => '' },
  };
  return { value, log, disk };
}

describe('exportDiagram', () => {
  it('grava o SVG como veio, o PNG em bytes e o PDF impresso', async () => {
    const d = deps();
    expect(await exportDiagram(d.value, 'p', 'svg', '<svg/>')).toBe('portal-x-diagrama-v1.svg');
    await exportDiagram(d.value, 'p', 'png', new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1]));
    await exportDiagram(d.value, 'p', 'pdf', '<svg id="d"/>');
    expect(d.log[0]).toBe('portal-x-diagrama-v1.svg:6');
    expect(d.log[1]).toBe('portal-x-diagrama-v1.png:5');
    expect(d.log[2]).toContain('<svg id="d"/>');
    expect(d.log[2]).not.toContain('<X>');
    expect(d.log[3]).toBe('portal-x-diagrama-v1.pdf:1');
  });

  it('leva o nome da vista no arquivo e no título do PDF', async () => {
    const d = deps();
    expect(await exportDiagram(d.value, 'p', 'svg', '<svg/>', 'Vendas & Cia')).toMatch(/^portal-x-diagrama-vendas-.*cia-v1\.svg$/);
    await exportDiagram(d.value, 'p', 'pdf', '<svg/>', '<Geral>');
    expect(d.log[1]).toContain('Arquitetura de Portal &#60;X&#62;: &#60;Geral&#62;</h1>');
  });

  it('recusa o que não é o formato pedido', async () => {
    const d = deps();
    await expect(exportDiagram(d.value, 'p', 'png', new Uint8Array([1, 2, 3, 4]))).rejects.toThrow('PNG');
    await expect(exportDiagram(d.value, 'p', 'svg', '<script/>')).rejects.toThrow('SVG');
    expect(d.log).toEqual([]);
  });
});

describe('saveConstitution', () => {
  it('numera, grava e commita só quando muda', async () => {
    const d = deps();
    const rules = await saveConstitution(d.value, 'p', [{ id: '', text: 'Só Postgres', forbids: ['MySQL'] }]);
    expect(rules[0]?.id).toBe('C-01');
    await saveConstitution(d.value, 'p', rules);
    expect(d.log).toEqual(['projeto: atualiza a constituição|projeto/constituicao.md']);
  });
});
