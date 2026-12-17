// Abre o app já buildado com LINTEL_SMOKE=1 três vezes, numa pasta de dados temporária:
// criar (projeto pela tela, git log, job derrubado no meio), reabrir (lista e job retomado)
// e reconstruir (sem o .sqlite, a lista volta das pastas). Rode `npm run build` antes.
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import electronPath from 'electron';

const base = mkdtempSync(join(tmpdir(), 'lintel-smoke-'));
const userData = join(base, 'dados');
const projects = join(base, 'projetos');
mkdirSync(userData, { recursive: true });
writeFileSync(join(userData, 'settings.json'), JSON.stringify({ defaultRoot: projects, knownRoots: [] }));

function run(step) {
  return new Promise((resolve) => {
    const env = { ...process.env, LINTEL_SMOKE: '1', LINTEL_SMOKE_STEP: step, LINTEL_USER_DATA: userData };
    delete env.ELECTRON_RUN_AS_NODE;
    const child = spawn(electronPath, ['.'], { env });
    let output = '';
    child.stdout.on('data', (chunk) => (output += chunk));
    child.stderr.on('data', (chunk) => process.stderr.write(chunk));
    const timer = setTimeout(() => {
      console.error(`smoke ${step}: o app não respondeu em 60 s`);
      child.kill();
    }, 60_000);
    child.on('exit', (code) => {
      clearTimeout(timer);
      const line = output.split('\n').find((l) => l.startsWith('LINTEL_SMOKE '));
      console.log(line ?? output);
      resolve(code ?? 1);
    });
  });
}

let code = 0;
for (const step of ['criar', 'reabrir', 'reconstruir']) {
  if (step === 'reconstruir')
    for (const suffix of ['', '-wal', '-shm']) rmSync(join(userData, `lintel.sqlite${suffix}`), { force: true });
  code = await run(step);
  if (code !== 0) break;
}
rmSync(base, { recursive: true, force: true });
process.exit(code);
