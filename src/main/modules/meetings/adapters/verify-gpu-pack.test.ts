import { execFileSync } from 'node:child_process';
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { link, mkdir, mkdtemp, realpath, rename, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { REQUIRED_GPU_FILES, verifyGpuPack } from './verify-gpu-pack';

const keys = generateKeyPairSync('ed25519');
const release = { publicKey: keys.publicKey, revision: 'test', files: [...REQUIRED_GPU_FILES, 'cuda/extra.dll'] };
const hash = createHash('sha256').update('original').digest('hex');
let root: string;
let directory: string;

function fixture(files = release.files) {
  const contents = Object.fromEntries(files.map(name => [name, hash]));
  const manifest = Buffer.from(JSON.stringify({ format: 'lintel-gpu-win32-x64-v1', revision: 'test', files: contents }));
  return { directory, manifest, signature: sign(null, manifest, keys.privateKey), release: { ...release, files } };
}

beforeEach(async () => {
  root = await realpath(await mkdtemp(join(tmpdir(), 'gpu-pack-')));
  directory = join(root, 'pack');
  for (const name of release.files) {
    const path = join(directory, name);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, 'original');
  }
});
afterEach(async () => rm(root, { recursive: true, force: true }));

it('confere o pacote assinado completo sem executar o conteúdo', async () => {
  await expect(verifyGpuPack(fixture())).resolves.toBeUndefined();
});

it('rejeita troca de chave, assinatura, revisão, bytes e nomes duplicados', async () => {
  const pack = fixture();
  const other = generateKeyPairSync('ed25519');
  await expect(verifyGpuPack({ ...pack, signature: sign(null, pack.manifest, other.privateKey) })).rejects.toThrow();
  await expect(verifyGpuPack({ ...pack, release: { ...release, revision: 'new' } })).rejects.toThrow();
  const duplicate = Buffer.from(pack.manifest.toString().replace('{', '{"revision":"bad",'));
  await expect(verifyGpuPack({ ...pack, manifest: duplicate, signature: sign(null, duplicate, keys.privateKey) })).rejects.toThrow();
  pack.manifest.fill(0);
  await expect(verifyGpuPack(pack)).rejects.toThrow();
});

it('rejeita pacote incompleto mesmo com assinatura válida', async () => {
  await expect(verifyGpuPack(fixture(release.files.slice(1)))).rejects.toThrow();
  const partial = fixture([...REQUIRED_GPU_FILES]);
  await rm(join(directory, 'cuda/extra.dll'));
  await expect(verifyGpuPack({ ...partial, release })).rejects.toThrow();
  await expect(verifyGpuPack(fixture())).rejects.toThrow();
});

it('rejeita adulteração, arquivo extra e diretório vazio inesperado', async () => {
  const extra = join(directory, 'extra');
  await mkdir(extra);
  await expect(verifyGpuPack(fixture())).rejects.toThrow();
  await rm(extra, { recursive: true });
  await writeFile(extra, 'original');
  await expect(verifyGpuPack(fixture())).rejects.toThrow();
  await rm(extra);
  await writeFile(join(directory, 'half-weights.bin'), 'alterado');
  await expect(verifyGpuPack(fixture())).rejects.toThrow();
});

it('recusa nomes ambíguos ou que saem do pacote', async () => {
  for (const name of ['../x', '/x', 'C:/x', 'a\\b', 'a:b', 'aux.dll', 'cuda/x.', 'cuda/x ', 'CUDA/EXTRA.DLL']) {
    await expect(verifyGpuPack(fixture([...release.files, name]))).rejects.toThrow();
  }
});

it('recusa hard links mesmo com conteúdo idêntico', async () => {
  await link(join(directory, 'encoder-mm.onnx'), join(root, 'modelo'));
  await expect(verifyGpuPack(fixture())).rejects.toThrow();
});

it('recusa junction na raiz e no meio do pacote', async () => {
  const alias = join(root, 'redirecionado');
  await symlink(directory, alias, 'junction');
  await expect(verifyGpuPack({ ...fixture(), directory: alias })).rejects.toThrow();
  const cuda = join(directory, 'cuda');
  const outside = join(root, 'outside');
  await rename(cuda, outside);
  await symlink(outside, cuda, 'junction');
  await expect(verifyGpuPack(fixture())).rejects.toThrow();
});

it('respeita cancelamento antes da leitura', async () => {
  const signal = AbortSignal.abort(new Error('cancelado'));
  await expect(verifyGpuPack({ ...fixture(), signal })).rejects.toThrow('cancelado');
});

it('o lançador do laboratório exige a política externa e interrompe a carga se o pacote mudar', async () => {
  const { manifest, signature } = fixture();
  const policy = JSON.stringify({
    publicKey: keys.publicKey.export({ type: 'spki', format: 'pem' }),
    revision: release.revision,
    files: release.files,
  });
  await writeFile(join(root, 'release.json'), policy);
  await writeFile(join(root, 'manifest.json'), manifest);
  await writeFile(join(root, 'manifest.sig'), signature);
  const launcher = join(process.cwd(), 'evals', '10wh', 'verify-pack.mjs');
  const check = () => execFileSync(process.execPath, [launcher, 'release.json'], { cwd: root, stdio: 'pipe' });
  check();
  await writeFile(join(directory, 'asrbridge.node'), 'alterado');
  expect(check).toThrow();
});
