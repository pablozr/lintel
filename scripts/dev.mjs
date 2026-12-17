// Sobe o Angular em modo dev, recompila main e preload ao salvar e abre o Electron.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import electronPath from 'electron';

const devUrl = 'http://localhost:4200';
const children = [];

function run(command, args, env = {}) {
  const child = spawn(command, args, { stdio: 'inherit', shell: true, env: { ...process.env, ...env } });
  children.push(child);
  return child;
}

function stopAll(code = 0) {
  for (const child of children) if (!child.killed) child.kill();
  process.exit(code);
}
process.on('SIGINT', () => stopAll());

run('npx', ['ng', 'serve', '--port', '4200']);
run('node', ['scripts/build-main.mjs', '--watch']);

for (;;) {
  const ready = existsSync('dist/main/main.js') && existsSync('dist/preload/preload.js');
  const served = await fetch(devUrl).then((r) => r.ok, () => false);
  if (ready && served) break;
  await sleep(500);
}

const electron = spawn(electronPath, ['.'], { stdio: 'inherit', env: { ...process.env, LINTEL_DEV_URL: devUrl } });
electron.on('exit', (code) => stopAll(code ?? 0));
