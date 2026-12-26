import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

function git(dir: string, ...args: string[]): string {
  return execFileSync('git', args, { cwd: dir, encoding: 'utf8', windowsHide: true, maxBuffer: 32 * 1024 * 1024 });
}

export function audioOutsideGit(dir: string): boolean {
  const paths = git(dir, 'ls-files', '-z') + git(dir, 'log', '--all', '--full-history', '-m', '--no-renames', '--name-only', '--format=', '-z');
  return !paths.split('\0').some((path) => /\.wav(?:\.part)?$/i.test(path));
}

/** O Git descompacta inclusive blobs antigos, árvores (nomes), tags e mensagens dos commits. */
export function copyContains(dir: string, sensitive: (text: string) => boolean): boolean {
  if (sensitive(git(dir, 'cat-file', '--batch-all-objects', '--batch'))) return true;
  const visit = (folder: string): boolean => readdirSync(folder, { withFileTypes: true }).some((entry) => {
    if (entry.name === '.git') return false;
    const path = join(folder, entry.name);
    return sensitive(entry.name) || (entry.isDirectory() ? visit(path) : !entry.isFile() || sensitive(readFileSync(path, 'utf8')));
  });
  return visit(dir);
}

export function repairedWav(wav: Buffer): boolean {
  return wav.length > 44 + 32_000 && wav.toString('ascii', 0, 4) === 'RIFF' &&
    wav.toString('ascii', 8, 16) === 'WAVEfmt ' && wav.toString('ascii', 36, 40) === 'data' &&
    wav.readUInt32LE(4) === wav.length - 8 && wav.readUInt32LE(40) === wav.length - 44 &&
    wav.readUInt16LE(20) === 1 && wav.readUInt16LE(22) === 1 && wav.readUInt32LE(24) === 16_000 &&
    wav.readUInt16LE(34) === 16 && wav.length % 2 === 0;
}
