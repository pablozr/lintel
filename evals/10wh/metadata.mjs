import { Buffer } from 'node:buffer';
import { open } from 'node:fs/promises';

// O limite vale durante a leitura mesmo se o arquivo crescer depois do stat.
export async function readMetadata(path, limit) {
  const file = await open(path, 'r');
  try {
    const stat = await file.stat();
    if (!stat.isFile() || stat.size > limit) throw new Error('Metadados inválidos');
    const bytes = Buffer.alloc(limit + 1);
    let offset = 0;
    while (offset <= limit) {
      const { bytesRead } = await file.read(bytes, offset, bytes.length - offset);
      if (bytesRead === 0) return bytes.subarray(0, offset);
      offset += bytesRead;
    }
    throw new Error('Metadados inválidos');
  } finally {
    await file.close();
  }
}
