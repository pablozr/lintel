import { createHash, verify, type KeyObject } from 'node:crypto';
import type { BigIntStats } from 'node:fs';
import { lstat, open, opendir, realpath } from 'node:fs/promises';
import { isAbsolute, join, resolve } from 'node:path';

// A lista completa vem da versão do app, inclusive cada dependência CUDA.
// Um manifesto válido de outra versão não pode autorizar um conjunto menor.
export interface GpuRelease {
  readonly publicKey: KeyObject;
  readonly revision: string;
  readonly files: readonly string[];
}

interface PackInput {
  directory: string;
  manifest: Uint8Array;
  signature: Uint8Array;
  release: GpuRelease;
  signal?: AbortSignal;
}

export const REQUIRED_GPU_FILES = Object.freeze([
  'asrbridge.node', 'voicebridge.node', 'encoder-mm.onnx', 'half-weights.bin', 'masked.onnx',
  'node_modules/sherpa-onnx-node/package.json',
  'node_modules/sherpa-onnx-node/sherpa-onnx.js',
  'node_modules/sherpa-onnx-win-x64/package.json',
  'node_modules/sherpa-onnx-win-x64/index.js',
  'node_modules/sherpa-onnx-win-x64/sherpa-onnx.node',
  'node_modules/sherpa-onnx-win-x64/sherpa-onnx-c-api.dll',
  'node_modules/sherpa-onnx-win-x64/onnxruntime.dll',
  'node_modules/sherpa-onnx-win-x64/onnxruntime_providers_cuda.dll',
  'node_modules/sherpa-onnx-win-x64/onnxruntime_providers_shared.dll',
  'cuda/cublasLt64_12.dll', 'cuda/nvrtc64_120_0.dll', 'cuda/cudnn_ops64_9.dll',
  'cuda/cudart64_12.dll', 'cuda/cudnn64_9.dll', 'cuda/cublas64_12.dll', 'cuda/cufft64_11.dll',
]);

function check(condition: unknown): asserts condition {
  if (!condition) throw new Error('Pacote de GPU inválido ou incompatível.');
}

function validSegment(name: string): boolean {
  // Exclui caminhos absolutos, .., fluxos NTFS, nomes de dispositivo e aliases 8.3.
  return /^[A-Za-z0-9_@-][A-Za-z0-9_.@-]*$/.test(name)
    && !name.endsWith('.') && !/^(con|prn|aux|nul|com[0-9]|lpt[0-9])(\.|$)/i.test(name);
}

function signedFiles({ manifest, signature, release }: PackInput): Map<string, string> {
  check(manifest.byteLength <= 1024 * 1024 && signature.byteLength === 64);
  check(release.publicKey.type === 'public' && release.publicKey.asymmetricKeyType === 'ed25519');
  const bytes = Buffer.from(manifest);
  check(verify(null, bytes, release.publicKey, signature));

  const value = JSON.parse(bytes.toString('utf8'));
  check(value?.format === 'lintel-gpu-win32-x64-v1');
  check(release.revision && value.revision === release.revision);
  check(value.files && typeof value.files === 'object' && !Array.isArray(value.files));
  // A forma compacta com estas três chaves rejeita duplicatas e campos ignorados.
  const canonical = { format: value.format, revision: value.revision, files: value.files };
  check(bytes.equals(Buffer.from(JSON.stringify(canonical))));

  const expected = new Set(release.files);
  check(expected.size === release.files.length && REQUIRED_GPU_FILES.every(name => expected.has(name)));
  const result = new Map<string, string>();
  const folded = new Set<string>();
  for (const [name, hash] of Object.entries(value.files)) {
    check(expected.delete(name) && !folded.has(name.toLowerCase()));
    check(name.split('/').every(validSegment));
    check(typeof hash === 'string' && /^[a-f0-9]{64}$/.test(hash));
    result.set(name, hash);
    folded.add(name.toLowerCase());
  }
  check(expected.size === 0);
  return result;
}

function unchanged(before: BigIntStats, after: BigIntStats): boolean {
  return before.dev === after.dev && before.ino === after.ino && before.size === after.size
    && before.mtimeNs === after.mtimeNs && before.ctimeNs === after.ctimeNs;
}

async function verifyFile(path: string, before: BigIntStats, hash: string, signal?: AbortSignal) {
  check(before.isFile() && before.nlink === 1n && before.size > 0n);
  const file = await open(path, 'r');
  try {
    check(unchanged(before, await file.stat({ bigint: true })));
    const digest = createHash('sha256');
    const buffer = Buffer.allocUnsafe(1024 * 1024);
    for (;;) {
      signal?.throwIfAborted();
      const { bytesRead } = await file.read(buffer);
      if (!bytesRead) break;
      digest.update(buffer.subarray(0, bytesRead));
    }
    check(digest.digest('hex') === hash);
    check(unchanged(before, await file.stat({ bigint: true })));
  } finally {
    await file.close();
  }
}

/**
 * Verifica sem carregar módulos. O instalador precisa proteger o diretório
 * contra gravação e troca desde a validação até o fim do processo de inferência.
 * Manifesto e assinatura ficam fora da árvore. Nunca aceitar a chave do pacote.
 */
export async function verifyGpuPack(input: PackInput): Promise<void> {
  const { directory, signal } = input;
  signal?.throwIfAborted();
  const files = signedFiles(input);
  check(isAbsolute(directory) && !directory.startsWith('\\\\') && !directory.startsWith('//'));
  const root = resolve(directory);
  check(await realpath(root) === root);
  const directories = new Set<string>(['']);
  for (const name of files.keys()) {
    const parts = name.split('/');
    for (let i = 1; i < parts.length; i++) directories.add(parts.slice(0, i).join('/'));
  }

  const snapshot = new Map<string, BigIntStats>();
  async function visit(relative: string): Promise<void> {
    signal?.throwIfAborted();
    const path = join(root, relative);
    const stat = await lstat(path, { bigint: true });
    check(!stat.isSymbolicLink() && await realpath(path) === path);
    snapshot.set(path, stat);
    if (stat.isDirectory()) {
      check(directories.delete(relative));
      for await (const entry of await opendir(path)) {
        check(validSegment(entry.name));
        await visit(relative ? relative + '/' + entry.name : entry.name);
      }
    } else {
      const hash = files.get(relative);
      check(hash);
      await verifyFile(path, stat, hash, signal);
      files.delete(relative);
    }
  }

  await visit('');
  check(!files.size && !directories.size);
  for (const [path, before] of snapshot) {
    signal?.throwIfAborted();
    check(unchanged(before, await lstat(path, { bigint: true })));
  }
}
