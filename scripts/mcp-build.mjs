// O pacote do servidor MCP, separado para o teste de ponta a ponta empacotar o mesmo que o app.
// Ele roda como Node (ELECTRON_RUN_AS_NODE), onde 'electron' não existe: os `index.ts` dos módulos
// reexportam adapters que o importam, e sem efeito colateral o que não é usado sai do pacote.
export const mcpBuild = {
  entryPoints: ['src/main/mcp-server.ts'],
  outfile: 'dist/main/mcp-server.js',
  plugins: [
    {
      name: 'sem-efeito-colateral',
      setup(build) {
        build.onResolve({ filter: /^\./ }, async ({ path, resolveDir, kind, pluginData }) => {
          if (pluginData === 'visto' || resolveDir.includes('node_modules')) return null;
          const found = await build.resolve(path, { resolveDir, kind, pluginData: 'visto' });
          return { ...found, sideEffects: false };
        });
      },
    },
  ],
};
