import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import process from 'node:process';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

export const root = resolve(import.meta.dirname, '../..');

// Os workers precisam resolver os pacotes nativos. O áudio fica fora do repositório.
export async function withWorkspace(run) {
  const cache = join(root, 'node_modules', '.cache');
  mkdirSync(cache, { recursive: true });
  const work = mkdtempSync(join(cache, 'lintel-audio-'));
  try {
    const audio = mkdtempSync(join(tmpdir(), 'lintel-audio-'));
    try {
      return await run(work, audio);
    } finally {
      rmSync(audio, { recursive: true, force: true, maxRetries: 3 });
    }
  } finally {
    rmSync(work, { recursive: true, force: true, maxRetries: 3 });
  }
}

export async function runElectron(script, config) {
  const electron = (await import('electron')).default;
  const configPath = join(config.workerDir, 'config.json');
  writeFileSync(configPath, JSON.stringify(config));
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;
  const child = spawn(electron, [fileURLToPath(script), '--config', configPath], { env, cwd: root });
  child.stderr.pipe(process.stderr, { end: false });
  let result;
  createInterface({ input: child.stdout }).on('line', (line) => {
    if (line.startsWith('PROGRESSO ')) process.stdout.write(line.slice(10) + '\n');
    if (line.startsWith('RESULTADO ')) result = line.slice(10);
  });
  const code = await new Promise((done, fail) => {
    child.once('error', fail);
    child.once('close', done);
  });
  if (code !== 0 || !result) throw new Error(`O Electron saiu com o código ${code}.`);
  return JSON.parse(result);
}

export async function electronMain(run) {
  const { app, utilityProcess } = await import('electron');
  app.on('window-all-closed', () => {});
  try {
    const config = JSON.parse(readFileSync(process.argv[process.argv.indexOf('--config') + 1], 'utf8'));
    await app.whenReady();
    const result = await run(config, utilityProcess);
    process.stdout.write(`RESULTADO ${JSON.stringify(result)}\n`, () => app.exit(0));
  } catch (error) {
    process.stderr.write(String(error.stack ?? error) + '\n', () => app.exit(1));
  }
}
