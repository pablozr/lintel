import type { BrowserWindow } from 'electron';
import { projectFiles, snapshot, writeFiles } from '../modules/mcp/mcp.fixture';
import { smokeUi } from './smoke-ui';

const TOGGLE = '[data-testid="agent-share-toggle"]';

/** Libera o projeto pela tela, consulta pelo comando que a tela copia, no Electron, desmarca e confere o bloqueio. */
export async function mcpThroughUi(
  win: BrowserWindow,
  js: <T>(code: string) => Promise<T>,
  waitForInRenderer: string,
  project: { id: string; dir: string },
  report: Record<string, unknown>,
  checks: Record<string, boolean>,
): Promise<void> {
  const { shot, click, has, text } = smokeUi(win, js, waitForInRenderer);
  const checked = (value: boolean) => has(`${TOGGLE}[aria-checked="${value}"]`);
  const files = projectFiles(project.id, 'não usado');
  delete files['projeto.yaml'];
  writeFiles(project.dir, files);

  await click('[data-testid="open-settings"]');
  await click('[data-secao="agentes"]');
  checks['vemDesligado'] = (await checked(false)) && (await has(`${TOGGLE}:disabled`));
  checks['avisaSemOcultacao'] = await has('[data-testid="agent-not-redacting"]');
  await shot('agentes-aviso', '[data-testid="agent-notice-accept"]');
  await click('[data-testid="agent-notice-accept"]');
  await click(`${TOGGLE}:not(:disabled)`);
  checks['liberou'] = await checked(true);

  const command = await text('[data-testid="agent-command"]');
  report['comando'] = command;
  // Sem tocar na área de transferência de quem está usando o PC.
  checks['copia'] = await js<boolean>(`(async () => {
    let copied = '';
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (value) => { copied = value; } } });
    document.querySelector('[data-testid="agent-copy-command"]').click();
    await new Promise((r) => setTimeout(r, 100));
    return copied === ${JSON.stringify(command.trim())};
  })()`);
  await shot('agentes-liberado', '[data-testid="agent-command"]');

  const variables = Object.fromEntries(
    [...command.matchAll(/--env (?:"([A-Z_]+)=([^"]*)"|([A-Z_]+)=(\S+))/g)].map((m) => [m[1] ?? m[3]!, m[2] ?? m[4]!]),
  );
  const [executable, script] = [...command.matchAll(/ "([^"=]+)"/g)].map((match) => match[1]!);
  // Só import dinâmico: o cliente é dependência de desenvolvimento e não vai no app instalado.
  const { Client } = await import('@modelcontextprotocol/client');
  const { StdioClientTransport } = await import('@modelcontextprotocol/client/stdio');
  const client = new Client({ name: 'smoke', version: '1.0.0' });
  await client.connect(new StdioClientTransport({ command: executable!, args: [script!], env: variables }));
  try {
    const call = async (name: string, input: Record<string, unknown>) => {
      const result = await client.callTool({ name, arguments: input });
      return (result.content as { text: string }[])[0]!.text;
    };
    const before = snapshot(project.dir);
    const decisions = await call('buscar_decisoes', { projeto: project.id, busca: 'pix' });
    report['decisoes'] = decisions;
    checks['respondeComAdrEFala'] = decisions.includes('adr/0001-cobrar-por-pix.md') && decisions.includes('"mmss": "00:05"') && decisions.includes('2026-12-20-1400');
    checks['nadaMudou'] = JSON.stringify(snapshot(project.dir)) === JSON.stringify(before);

    await click(TOGGLE);
    checks['desmarcou'] = await checked(false);
    const blocked = await call('buscar_decisoes', { projeto: project.id });
    checks['bloqueou'] = blocked.includes('não liberado') && !blocked.includes('Pix');
  } finally {
    await client.close();
  }
}
