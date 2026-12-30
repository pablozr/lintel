import { mkdtempSync, readdirSync, readFileSync, symlinkSync, writeFileSync, lstatSync } from 'node:fs';
import * as fsp from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { FsArtifactFiles } from './fs-artifact-files';

vi.mock('node:fs/promises', async (original) => {
  const real = await original<typeof import('node:fs/promises')>();
  return { ...real, readFile: vi.fn(real.readFile), writeFile: vi.fn(real.writeFile), rename: vi.fn(real.rename) };
});

const real = await vi.importActual<typeof import('node:fs/promises')>('node:fs/promises');
const files = new FsArtifactFiles();
let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'lintel-files-'));
  writeFileSync(join(dir, 'a.yaml'), 'antigo');
});

afterEach(async () => {
  vi.mocked(fsp.readFile).mockImplementation(real.readFile);
  vi.mocked(fsp.writeFile).mockImplementation(real.writeFile);
  vi.mocked(fsp.rename).mockImplementation(real.rename);
  await real.rm(dir, { recursive: true, force: true });
});

const content = () => readFileSync(join(dir, 'a.yaml'), 'utf8');
const locked = () => Promise.reject(Object.assign(new Error('operation not permitted'), { code: 'EPERM' }));

it('grava por um temporário, que não sobra na pasta', async () => {
  await files.write(dir, 'a.yaml', 'novo');
  expect([content(), readdirSync(dir)]).toEqual(['novo', ['a.yaml']]);
});

it('se a gravação para no meio, o arquivo antigo fica inteiro e o temporário some', async () => {
  vi.mocked(fsp.writeFile).mockImplementation(async (path) => {
    await real.writeFile(path as string, 'met');
    throw new Error('disco cheio');
  });
  await expect(files.write(dir, 'a.yaml', 'metade nova')).rejects.toThrow('disco cheio');
  expect([content(), readdirSync(dir)]).toEqual(['antigo', ['a.yaml']]);
});

it('uma falha na troca não apaga o arquivo antigo nem deixa o temporário', async () => {
  vi.mocked(fsp.rename).mockRejectedValue(Object.assign(new Error('erro de disco'), { code: 'EIO' }));
  await expect(files.write(dir, 'a.yaml', 'novo')).rejects.toThrow('erro de disco');
  expect([content(), readdirSync(dir)]).toEqual(['antigo', ['a.yaml']]);
});

it('destino preso por pouco tempo: tenta de novo', async () => {
  vi.mocked(fsp.rename).mockImplementationOnce(locked);
  await files.write(dir, 'a.yaml', 'novo');
  expect([content(), readdirSync(dir)]).toEqual(['novo', ['a.yaml']]);
});

it('destino preso o tempo todo: grava direto, como antes, sem deixar o temporário', async () => {
  vi.mocked(fsp.rename).mockImplementation(locked);
  await files.write(dir, 'a.yaml', 'novo');
  expect([content(), readdirSync(dir)]).toEqual(['novo', ['a.yaml']]);
});

it('arquivo que é link continua link, e o destino dele é atualizado', async ({ skip }) => {
  try {
    symlinkSync(join(dir, 'a.yaml'), join(dir, 'link.yaml'), 'file');
  } catch {
    // No Windows, criar link de arquivo pede modo de desenvolvedor.
    skip();
  }
  await files.write(dir, 'link.yaml', 'novo');
  expect([content(), lstatSync(join(dir, 'link.yaml')).isSymbolicLink()]).toEqual(['novo', true]);
});

const refused = (code: string) => () => Promise.reject(Object.assign(new Error(code), { code }));

it('arquivo que não existe é null', async () => {
  expect(await files.read(dir, 'nada.yaml')).toBeNull();
  expect(await files.read(dir, 'pasta/nada.yaml')).toBeNull();
});

it.each(['EBUSY', 'EPERM', 'EACCES'])('leitura presa por pouco tempo (%s): tenta de novo', async (code) => {
  vi.mocked(fsp.readFile).mockImplementationOnce(refused(code)).mockImplementationOnce(refused(code));
  expect(await files.read(dir, 'a.yaml')).toBe('antigo');
});

it('leitura presa o tempo todo é erro com o caminho, e não "não existe"', async () => {
  vi.mocked(fsp.readFile).mockImplementation(refused('EBUSY'));
  await expect(files.read(dir, 'a.yaml')).rejects.toThrow('Não deu para ler a.yaml: outro programa');
});

it.each(['EISDIR', 'ENOTDIR', 'EIO'])('outra falha de leitura (%s) é erro na primeira vez', async (code) => {
  vi.mocked(fsp.readFile).mockClear();
  vi.mocked(fsp.readFile).mockImplementation(refused(code));
  await expect(files.read(dir, 'a.yaml')).rejects.toThrow(`Não deu para ler a.yaml (${code})`);
  expect(fsp.readFile).toHaveBeenCalledTimes(1);
});

it('transcrição presa é erro com o caminho a partir do projeto, e não reunião sem falas', async () => {
  await files.write(dir, 'reunioes/2026-12-10-1400/transcricao.json', '{}');
  vi.mocked(fsp.readFile).mockImplementation(refused('EBUSY'));
  await expect(files.meetingSegments(dir)).rejects.toThrow('reunioes/2026-12-10-1400/transcricao.json');
});
