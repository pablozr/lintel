import { describe, expect, it } from 'vitest';
import type { ArtifactsDeps } from '../ports';
import { exportPdf, pdfFileName } from './export-pdf';

function deps(chosen: string | null) {
  const written: { path: string; bytes: Uint8Array }[] = [];
  const printed: { html: string; footer: string }[] = [];
  const value: ArtifactsDeps = {
    files: {
      assertPlainFolder: async () => undefined,
      readBytes: async () => null,
      writeBytes: async () => undefined,
      read: async (_dir, path) => (path === 'requisitos/requisitos.md' ? '# Requisitos\n\nTexto.' : null),
      write: async () => undefined,
      list: async () => [],
      remove: async () => undefined,
      meetingSegments: async () => new Map(),
    },
    stages: {
      dir: async () => 'C:/p',
      stage: async () => ({
        dir: 'C:/p',
        projectName: 'Portal do Cliente',
        versions: [
          { hash: 'h2', date: '2026-12-18', message: 'b', approval: { version: 1, by: 'Ana', date: '2026-12-18' } },
          { hash: 'h1', date: '2026-12-17', message: 'a' },
        ],
      }),
    },
    printer: {
      print: async (html, footer) => {
        printed.push({ html, footer });
        return new Uint8Array([37, 80, 68, 70]);
      },
    },
    pdf: { choose: async () => chosen, write: async (path, bytes) => void written.push({ path, bytes }) },
    zip: () => new Uint8Array(),
    commits: { tracked: async () => [], ignored: async () => [], commit: async () => undefined, read: async (_dir, hash, path) => hash === 'h2' && path === 'requisitos/requisitos.md' ? '# Requisitos\n\nTexto.' : null },
    issues: {} as ArtifactsDeps['issues'],
    images: { choose: async () => null },
    agentActive: () => false,
    clock: { now: () => '2026-12-18T10:00:00' },
  };
  return { value, written, printed };
}

describe('exportPdf', () => {
  it('imprime a versão atual e grava no arquivo escolhido', async () => {
    const d = deps('C:/out/req.pdf');
    d.value.files.read = async () => '# Requisitos\r\n\r\nTexto.';
    expect(await exportPdf(d.value, 'p1', 'requisitos', 'requisitos.md')).toBe('C:/out/req.pdf');
    expect(d.written).toHaveLength(1);
    expect(d.printed[0]?.html).toContain('<dd>v2</dd>');
    expect(d.printed[0]?.html).toContain('Aprovado por Ana');
    expect(d.printed[0]?.footer).toContain('commit h2');
  });

  it('identifica a edição local como rascunho sem atribuir a aprovação do commit', async () => {
    const d = deps('x');
    d.value.files.read = async () => '# Edição local';
    await exportPdf(d.value, 'p1', 'requisitos', 'requisitos.md');
    expect(d.printed[0]?.html).toContain('Edição local');
    expect(d.printed[0]?.html).toContain('<dd>Rascunho</dd>');
    expect(d.printed[0]?.html).not.toContain('Aprovado por Ana');
    expect(d.printed[0]?.footer).toContain('Rascunho');
    expect(d.printed[0]?.footer).not.toContain('commit h2');
  });

  it('cancelar o "Salvar como" não imprime nada', async () => {
    const d = deps(null);
    expect(await exportPdf(d.value, 'p1', 'requisitos', 'requisitos.md')).toBeNull();
    expect(d.printed).toHaveLength(0);
  });

  it('recusa caminho fora da etapa', async () => {
    await expect(exportPdf(deps('x').value, 'p1', 'requisitos', '../projeto.yaml')).rejects.toThrow('Documento inválido');
    await expect(exportPdf(deps('x').value, 'p1', 'requisitos', '../a.md')).rejects.toThrow('Documento inválido');
  });

  it('dá ao arquivo o nome do projeto, da etapa e da versão', () => {
    expect(pdfFileName('Portal do Cliente', 'requisitos', 'requisitos.md', 3)).toBe('portal-do-cliente-requisitos-v3.pdf');
    expect(pdfFileName('Ação & Cia', 'ata', '2026-12-17-1430.md', 1)).toBe('acao-cia-ata-2026-12-17-1430-v1.pdf');
  });
});
