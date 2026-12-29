import { expect, it } from 'vitest';
import { parseRegistry } from './windows-graphics-card';

it('lê o valor de cada driver do registro, em qualquer idioma do Windows', () => {
  const output = [
    '',
    'HKEY_LOCAL_MACHINE\\SYSTEM\\Class\\{4d36e968}\\0000',
    '    DriverDesc    REG_SZ    NVIDIA GeForce RTX 3060',
    '',
    'HKEY_LOCAL_MACHINE\\SYSTEM\\Class\\{4d36e968}\\0001',
    '    DriverDesc    REG_SZ    Parsec Virtual Display Adapter',
    '',
    'Fim da pesquisa: 2 correspondência(s) encontrada(s).',
  ].join('\r\n');
  expect([...parseRegistry(output, 'DriverDesc').values()]).toEqual(['NVIDIA GeForce RTX 3060', 'Parsec Virtual Display Adapter']);
  const memory = 'HKEY_LOCAL_MACHINE\\X\\0000\r\n    HardwareInformation.qwMemorySize    REG_QWORD    0x300000000\r\n';
  expect([...parseRegistry(memory, 'HardwareInformation.qwMemorySize').values()].map(Number)).toEqual([12 * 1024 ** 3]);
});
