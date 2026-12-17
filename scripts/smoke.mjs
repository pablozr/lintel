// Abre o app já buildado com LINTEL_SMOKE=1 e falha se o renderer não estiver isolado
// ou se a versão não chegar do main. Rode `npm run build` antes.
import { spawn } from 'node:child_process';
import electronPath from 'electron';

const child = spawn(electronPath, ['.'], { env: { ...process.env, LINTEL_SMOKE: '1' } });
let output = '';
child.stdout.on('data', (chunk) => (output += chunk));
child.stderr.on('data', (chunk) => process.stderr.write(chunk));

const timer = setTimeout(() => {
  console.error('smoke: o app não respondeu em 60 s');
  child.kill();
  process.exit(1);
}, 60_000);

child.on('exit', (code) => {
  clearTimeout(timer);
  const line = output.split('\n').find((l) => l.startsWith('LINTEL_SMOKE '));
  console.log(line ?? output);
  process.exit(code ?? 1);
});
