import { delimiter } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { mergePath, refreshPath } from './path';

const join = (...dirs: string[]) => dirs.join(delimiter);
let before: string | undefined;
beforeEach(() => (before = process.env['PATH']));
afterEach(() => (process.env['PATH'] = before));

it('acrescenta só as pastas novas, sem mudar a ordem nem repetir por caixa ou barra no fim', () => {
  const current = join('C:\\Windows', 'C:\\Node\\');
  expect(mergePath(current, join('c:\\windows\\', 'C:\\Git\\cmd', 'C:\\node', '', 'C:\\Git\\cmd\\'))).toBe(join(current, 'C:\\Git\\cmd'));
});

it('buscas ao mesmo tempo leem o registro uma vez, e uma falha deixa o PATH como está', async () => {
  let reads = 0;
  const read = async () => {
    reads++;
    return 'C:\\Instalado agora';
  };
  await Promise.all([refreshPath(read, 1_000_000), refreshPath(read, 1_000_001)]);
  expect(reads).toBe(1);
  expect(process.env['PATH']).toContain('C:\\Instalado agora');
  const path = process.env['PATH'];
  await refreshPath(() => Promise.reject(new Error('sem PowerShell')), 2_000_000);
  expect(process.env['PATH']).toBe(path);
});
