// Sobe o Angular em modo dev, recompila main e preload ao salvar e abre o Electron.
import { fork, spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import electronPath from 'electron';

const devUrl = 'http://localhost:4200';
const children = [];

function stopAll(code) {
  for (const child of children) if (child.exitCode === null && !child.killed) child.kill();
  process.exit(code);
}

function monitor(child, app = false) {
  children.push(child);
  child.on('error', (error) => {
    console.error(error);
    stopAll(1);
  });
  child.on('exit', (code) => stopAll(app ? code ?? 1 : code || 1));
}
process.on('SIGINT', () => stopAll(0));
process.on('SIGTERM', () => stopAll(0));

const timeout = setTimeout(() => {
  console.error('Tempo esgotado esperando o Angular e a compilação do Electron.');
  stopAll(1);
}, 120_000);

monitor(spawn(process.execPath, ['node_modules/@angular/cli/bin/ng.js', 'serve', '--port', '4200'], { stdio: 'inherit' }));
const compiler = fork('scripts/build-main.mjs', ['--watch']);
monitor(compiler);
await new Promise((resolve) => compiler.once('message', (message) => {
  if (message !== 'ready') stopAll(1);
  resolve();
}));

while (!await fetch(devUrl, { method: 'HEAD', signal: AbortSignal.timeout(3000) }).then((r) => r.ok, () => false)) {
  await sleep(500);
}
clearTimeout(timeout);
monitor(spawn(electronPath, ['.'], { stdio: 'inherit', env: { ...process.env, LINTEL_DEV_URL: devUrl } }), true);
