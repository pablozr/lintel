import { execFile } from 'node:child_process';
import { delimiter } from 'node:path';

/** O Windows entrega o PATH ao processo quando ele nasce: o que se instala depois só aparece no registro. */
const READ_PATH =
  '[Console]::OutputEncoding = [Text.Encoding]::UTF8; ' +
  "[Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [Environment]::GetEnvironmentVariable('Path','User')";

/** Várias buscas ao mesmo tempo (um provedor cada) leem o registro uma vez só. */
const FRESH_MS = 3_000;
let last: { at: number; done: Promise<void> } | null = null;

/** Acrescenta ao PATH do app as pastas de programas instalados depois que ele abriu. */
export function refreshPath(read: () => Promise<string> = readSystemPath, now = Date.now()): Promise<void> {
  if (last && now - last.at < FRESH_MS) return last.done;
  const done = read()
    .then((path) => {
      process.env['PATH'] = mergePath(process.env['PATH'] ?? '', path);
    })
    // Sem ler o registro, o app segue com o PATH que tem.
    .catch(() => undefined);
  last = { at: now, done };
  return done;
}

/** `current` mais as pastas de `system` que faltam nele, no fim: a ordem que o app já usa não muda. */
export function mergePath(current: string, system: string): string {
  const key = (dir: string) => dir.replace(/[\\/]+$/, '').toLowerCase();
  const seen = new Set(current.split(delimiter).map(key));
  const added = system
    .split(delimiter)
    .map((dir) => dir.trim())
    .filter((dir) => dir && !seen.has(key(dir)) && seen.add(key(dir)));
  return [current, ...added].filter(Boolean).join(delimiter);
}

function readSystemPath(): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', READ_PATH],
      { timeout: 10_000, windowsHide: true, encoding: 'utf8' },
      (error, stdout) => (error ? reject(error) : resolve(stdout)),
    );
  });
}
