import process from 'node:process';
import { createPublicKey } from 'node:crypto';
import { readMetadata } from './metadata.mjs';
import { realpath } from 'node:fs/promises';
import { isAbsolute, relative, resolve, sep } from 'node:path';
import { verifyGpuPack } from '../../src/main/modules/meetings/adapters/verify-gpu-pack.ts';

// A chave e a lista de arquivos vêm de uma fonte independente da distribuição.
const directory = resolve('pack');
const policy = await realpath(process.argv[2]);
const location = relative(await realpath(directory), policy);
if (!location || (!location.startsWith('..' + sep) && !isAbsolute(location))) {
  throw new Error('A política de confiança deve ficar fora do pacote.');
}

const { publicKey, revision, files } = JSON.parse((await readMetadata(policy, 1024 * 1024)).toString('utf8'));
await verifyGpuPack({
  directory,
  manifest: await readMetadata('manifest.json', 1024 * 1024),
  signature: await readMetadata('manifest.sig', 64),
  release: { publicKey: createPublicKey(publicKey), revision, files },
});
