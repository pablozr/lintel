import { rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { build, type BuildOptions } from 'esbuild';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { appData, snapshot } from '../src/main/modules/mcp/mcp.fixture';

/** O servidor empacotado como no app, num processo à parte, e um cliente MCP de verdade falando por stdio. */
describe('servidor MCP por stdio', () => {
  const data = appData([{ id: 'loja', name: 'Loja' }], ['loja']);
  const client = new Client({ name: 'teste', version: '1.0.0' });
  const call = async (name: string, args: Record<string, unknown> = {}) => {
    const result = await client.callTool({ name, arguments: args });
    const [first] = result.content as { type: string; text: string }[];
    return { isError: result.isError === true, text: first!.text };
  };

  beforeAll(async () => {
    const script = join(data.base, 'mcp-server.js');
    const { mcpBuild } = (await import(pathToFileURL(resolve('scripts/mcp-build.mjs')).href)) as { mcpBuild: BuildOptions };
    await build({ ...mcpBuild, outfile: script, bundle: true, platform: 'node', format: 'cjs', target: 'node22', external: ['electron'], logLevel: 'silent' });
    await client.connect(new StdioClientTransport({ command: process.execPath, args: [script], env: { LINTEL_USER_DATA: data.userData } }));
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

  it('responde por que escolhemos Pix e bloqueia o projeto desmarcado no meio da sessão', async () => {
    const before = snapshot(join(data.base, 'projetos'));
    expect(JSON.parse((await call('listar_projetos')).text)).toMatchObject({ projetos: [{ id: 'loja' }] });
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
