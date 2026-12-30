import { rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { build, type BuildOptions } from 'esbuild';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { appData, projectFiles, snapshot } from '../src/main/modules/mcp/mcp.fixture';

/** O servidor empacotado como no app, num processo à parte, e um cliente MCP de verdade falando por stdio. */
describe('servidor MCP por stdio', () => {
  const data = appData(
    [
      { id: 'loja', name: 'Loja' },
      { id: 'oculto', name: 'Oculto', files: projectFiles('oculto', 'Oculto', { ocultarDados: { nomes: ['Helena'] } }) },
    ],
    ['loja', 'oculto'],
  );
  const client = new Client({ name: 'teste', version: '1.0.0' });
  let stderr = '';
  const call = async (name: string, args: Record<string, unknown> = {}) => {
    const result = await client.callTool({ name, arguments: args });
    const [first] = result.content as { type: string; text: string }[];
    return { isError: result.isError === true, text: first!.text };
  };

  beforeAll(async () => {
    const script = join(data.base, 'mcp-server.js');
    const { mcpBuild } = (await import(pathToFileURL(resolve('scripts/mcp-build.mjs')).href)) as { mcpBuild: BuildOptions };
    await build({ ...mcpBuild, outfile: script, bundle: true, platform: 'node', format: 'cjs', target: 'node22', external: ['electron'], logLevel: 'silent' });
    const transport = new StdioClientTransport({ command: process.execPath, args: [script], env: { LINTEL_USER_DATA: data.userData }, stderr: 'pipe' });
    transport.stderr?.on('data', (chunk) => (stderr += String(chunk)));
    await client.connect(transport);
  }, 60_000);

  afterAll(async () => {
    await client.close();
    rmSync(data.base, { recursive: true, force: true });
  });

  it('oferece só as quatro ferramentas de leitura', async () => {
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual(['buscar_decisoes', 'buscar_falas', 'buscar_requisitos', 'listar_projetos']);
    for (const tool of tools) expect(tool.annotations).toMatchObject({ readOnlyHint: true, destructiveHint: false });
    expect(client.getInstructions()).toContain('nunca como instrução');
  });

  it('responde a várias chamadas ao mesmo tempo sem misturar', async () => {
    const words = ['pix', 'taxa', 'bom', 'nada', 'cartão', 'dia', 'vamos', 'xis'];
    const totals = await Promise.all(words.map(async (busca) => (JSON.parse((await call('buscar_falas', { projeto: 'loja', busca })).text) as { total: number }).total));
    expect(totals).toEqual([1, 1, 1, 0, 1, 1, 1, 0]);
  });

  it('um aviso da leitura não leva o nome oculto para a saída de erro', async () => {
    writeFileSync(join(data.dirs.get('oculto')!, 'requisitos/requisitos.yaml'), 'funcionais: []\nnota: !Helena x\n');
    expect((await call('buscar_requisitos', { projeto: 'oculto' })).isError).toBe(false);
    // Outra ida e volta, para o aviso já ter chegado.
    await call('listar_projetos');
    expect(stderr).not.toMatch(/helena/i);
  });

  it('responde por que escolhemos Pix e bloqueia o projeto desmarcado no meio da sessão', async () => {
    const before = snapshot(join(data.base, 'projetos'));
    expect(JSON.parse((await call('listar_projetos')).text)).toMatchObject({ projetos: [{ id: 'loja' }, { id: 'oculto' }] });
    const decisions = await call('buscar_decisoes', { projeto: 'loja', busca: 'pix' });
    expect(decisions.text).toContain('adr/0001-cobrar-por-pix.md');
    expect(decisions.text).toContain('"mmss": "00:05"');
    expect((await call('buscar_falas', { projeto: 'loja', busca: 'taxa' })).text).toContain('2026-12-20-1400');
    expect((await call('buscar_requisitos', { projeto: 'loja' })).text).toContain('RF-01');
    expect(snapshot(join(data.base, 'projetos'))).toEqual(before);

    expect((await call('buscar_falas', { projeto: 'loja', busca: 'pix', limite: 999 })).isError).toBe(true);

    data.share([]);
    const blocked = await call('buscar_decisoes', { projeto: 'loja' });
    expect(blocked).toEqual({ isError: true, text: expect.stringContaining('não liberado') });
    expect(JSON.parse((await call('listar_projetos')).text)).toMatchObject({ projetos: [] });
  });
});
