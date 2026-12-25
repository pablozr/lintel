import { execFile } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { refreshPath } from '../../../platform/path';

export interface CommandResult {
  code: number | null;
  stdout: string;
  stderr: string;
}

/** Roda um executável sem shell e devolve a saída, mesmo quando ele sai com erro. */
export function runCommand(
  file: string,
  args: string[],
  options: { env?: NodeJS.ProcessEnv; timeoutMs?: number } = {},
): Promise<CommandResult> {
  return new Promise((done) => {
    execFile(
      file,
      args,
      { env: options.env ?? process.env, timeout: options.timeoutMs ?? 20_000, windowsHide: true, encoding: 'utf8' },
      (error, stdout, stderr) => {
        const code = error ? (typeof error.code === 'number' ? error.code : null) : 0;
        done({ code, stdout, stderr: stderr || (error && !stdout ? error.message : '') });
      },
    );
  });
}

/**
 * O caminho do `.exe` de um CLI instalado (ADR-0025). O npm instala um `.cmd` que chama o `.exe`;
 * os SDKs querem o executável, e rodar `.cmd` sem shell não funciona no Windows.
 */
export async function findExecutable(name: string): Promise<string | null> {
  const found = await whereExecutable(name);
  if (found) return found;
  // Instalado com o Lintel aberto: o PATH novo ainda não está neste processo.
  await refreshPath();
  return whereExecutable(name);
}

async function whereExecutable(name: string): Promise<string | null> {
  const { code, stdout } = await runCommand('where.exe', [name], { timeoutMs: 10_000 });
  if (code !== 0) return null;
  const found = stdout.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const exe = found.find((path) => path.toLowerCase().endsWith('.exe'));
  if (exe) return exe;
  for (const cmd of found.filter((path) => path.toLowerCase().endsWith('.cmd'))) {
    const target = exeFromCmdShim(await readFile(cmd, 'utf8').catch(() => ''), dirname(cmd));
    if (target) return target;
  }
  return null;
}

/** Acha o `.exe` que um `.cmd` do npm chama (`"%dp0%\node_modules\...\x.exe" %*`). */
export function exeFromCmdShim(content: string, cmdDir: string): string | null {
  const match = content.match(/"%~?dp0%?\\([^"]+?\.exe)"/i);
  return match?.[1] ? resolve(cmdDir, match[1]) : null;
}

/** Encerra o processo e os filhos dele. No Windows, `kill` não leva a árvore. */
export function killTree(pid: number | undefined): Promise<void> {
  if (!pid) return Promise.resolve();
  return runCommand('taskkill', ['/pid', String(pid), '/T', '/F'], { timeoutMs: 10_000 }).then(() => undefined);
}
