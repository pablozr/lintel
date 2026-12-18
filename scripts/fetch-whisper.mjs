// Baixa o whisper.cpp (build de CPU, fixado por versão e sha256) para resources/whisper,
// de onde o electron-builder o leva para o instalador (ADR-0009). Roda sozinho no build;
// se o binário já está lá, não faz nada.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const VERSION = 'b5907';
const URL = `https://github.com/ggml-org/whisper.cpp/releases/download/${VERSION}/whisper-bin-x64.zip`;
const SHA256 = 'ecca07b277d943e9b9f4712856a144b857271a6b333104e511e1988e80db582b';
/** Só o que o Lintel chama, mais as dlls de que eles dependem. */
const KEEP = /^(whisper-cli\.exe|whisper-vad-speech-segments\.exe|.*\.dll)$/i;

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const target = join(root, 'resources', 'whisper');
const stamp = join(target, 'VERSION');

if (existsSync(join(target, 'whisper-cli.exe')) && existsSync(stamp)) {
  console.log(`whisper.cpp já está em ${target}.`);
  process.exit(0);
}

console.log(`Baixando o whisper.cpp ${VERSION}...`);
const response = await fetch(URL);
if (!response.ok) throw new Error(`Download do whisper.cpp falhou: HTTP ${response.status}`);
const zip = Buffer.from(await response.arrayBuffer());
const sha256 = createHash('sha256').update(zip).digest('hex');
if (sha256 !== SHA256) throw new Error(`O zip do whisper.cpp não confere: sha256 ${sha256}`);

const work = mkdtempSync(join(tmpdir(), 'lintel-whisper-'));
try {
  writeFileSync(join(work, 'whisper.zip'), zip);
  // O tar do Windows (bsdtar) abre zip; o do Git Bash não, por isso o caminho completo.
  const tar = process.platform === 'win32' ? join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe') : 'tar';
  const result = spawnSync(tar, ['-xf', join(work, 'whisper.zip'), '-C', work], { stdio: 'inherit' });
  if (result.status !== 0) throw new Error('Não foi possível extrair o zip do whisper.cpp.');
  rmSync(target, { recursive: true, force: true });
  mkdirSync(target, { recursive: true });
  for (const name of readdirSync(join(work, 'Release'))) if (KEEP.test(name)) cpSync(join(work, 'Release', name), join(target, name));
  writeFileSync(
    join(target, 'LICENSE.txt'),
    'whisper.cpp, MIT License, Copyright (c) 2023-2026 The ggml authors.\nhttps://github.com/ggml-org/whisper.cpp/blob/master/LICENSE\n',
  );
  writeFileSync(stamp, `${VERSION}\n`);
  console.log(`whisper.cpp ${VERSION} em ${target}.`);
} finally {
  rmSync(work, { recursive: true, force: true });
}
