import { createCipheriv, createDecipheriv, randomBytes, scrypt, type ScryptOptions } from 'node:crypto';
import type { VoiceVault } from '../ports';

const FORMAT = 'lintel-vozes';
/** Custa cerca de 128 MB e uma fração de segundo por tentativa: encarece adivinhar a senha. */
const COST: ScryptOptions = { N: 2 ** 17, r: 8, p: 1, maxmem: 256 * 1024 * 1024 };

/** AES-256-GCM com a chave tirada da senha por scrypt. O GCM acusa senha errada e arquivo mexido. */
export class ScryptVoiceVault implements VoiceVault {
  async seal(text: string, password: string): Promise<Uint8Array> {
    const salt = randomBytes(16);
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', await deriveKey(password, salt), iv);
    const data = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
    const parts = { sal: salt, iv, selo: cipher.getAuthTag(), dados: data };
    const body = Object.fromEntries(Object.entries(parts).map(([key, value]) => [key, value.toString('base64')]));
    return Buffer.from(JSON.stringify({ formato: FORMAT, versao: 1, ...body }), 'utf8');
  }

  async open(bytes: Uint8Array, password: string): Promise<string> {
    const { sal, iv, selo, dados } = readEnvelope(bytes);
    const decipher = createDecipheriv('aes-256-gcm', await deriveKey(password, sal), iv, { authTagLength: 16 });
    decipher.setAuthTag(selo);
    try {
      return Buffer.concat([decipher.update(dados), decipher.final()]).toString('utf8');
    } catch {
      throw new Error('Senha errada, ou o arquivo foi alterado.');
    }
  }
}

function readEnvelope(bytes: Uint8Array): Record<'sal' | 'iv' | 'selo' | 'dados', Buffer> {
  let raw: Record<string, unknown> | null = null;
  try {
    raw = JSON.parse(Buffer.from(bytes).toString('utf8')) as Record<string, unknown> | null;
  } catch {
    // Cai na recusa abaixo.
  }
  if (raw?.['formato'] !== FORMAT) throw new Error('Este arquivo não é uma cópia de vozes do Lintel.');
  if (raw['versao'] !== 1) throw new Error('Esta cópia foi feita por uma versão mais nova do Lintel. Atualize o app.');
  const part = (key: string) => Buffer.from(typeof raw[key] === 'string' ? raw[key] : '', 'base64');
  const envelope = { sal: part('sal'), iv: part('iv'), selo: part('selo'), dados: part('dados') };
  if (envelope.iv.length !== 12 || envelope.selo.length !== 16) throw new Error('A cópia das vozes está estragada.');
  return envelope;
}

function deriveKey(password: string, salt: Uint8Array): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    // NFKC: a mesma senha com acento dá a mesma chave, digitada em qualquer teclado.
    scrypt(password.normalize('NFKC'), salt, 32, COST, (error, key) => (error ? reject(error) : resolve(key)));
  });
}
