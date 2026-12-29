import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';

it('só regenera referências marcadas como roteiro e valida as falas antes de gravar', () => {
  const root = mkdtempSync(join(tmpdir(), 'lintel-roteiro-'));
  try {
    const dir = join(root, 'caso');
    mkdirSync(dir);
    const meta = join(dir, 'meta.yaml');
    const ref = join(dir, 'transcricao-ref.json');
    const checklist = join(dir, 'checklist.yaml');
    const run = () => spawnSync(process.execPath, ['scripts/roteiro-para-ref.mjs', root], { encoding: 'utf8' });
    writeFileSync(join(dir, 'roteiro.md'), 'F01 · Ana: Bom dia!');
    writeFileSync(meta, 'participantes: [{nome: Ana, trilha: mic}]\n');
    writeFileSync(ref, 'gravação');
    writeFileSync(checklist, 'item:\n  fala: F01\n  fonte: "00:20"');
    expect(run().status).toBe(0);
    expect(readFileSync(ref, 'utf8')).toBe('gravação');
    expect(readFileSync(checklist, 'utf8')).toContain('00:20');

    writeFileSync(meta, 'transcricao: roteiro\n', { flag: 'a' });
    writeFileSync(checklist, 'item:\n  fala: F02');
    expect(run().stderr).toContain('caso: F02');
    expect(readFileSync(ref, 'utf8')).toBe('gravação');
    writeFileSync(checklist, 'item:\n  fala: F01');
    expect(run().status).toBe(0);
    expect(readFileSync(ref, 'utf8')).toContain('Bom dia!');
    expect(readFileSync(checklist, 'utf8')).toContain('00:01');
  } finally {
    rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
});

it('ignora o cache do Whisper com versão errada, VAD ausente ou DLL vazia', () => {
  const root = mkdtempSync(join(tmpdir(), 'lintel-whisper-cache-'));
  try {
    const dir = join(root, 'resources', 'whisper');
    mkdirSync(dir, { recursive: true });
    mkdirSync(join(root, 'scripts'));
    copyFileSync('scripts/fetch-whisper.mjs', join(root, 'scripts', 'fetch-whisper.mjs'));
    const run = () => spawnSync(process.execPath, ['-e',
      "globalThis.fetch = () => { throw Error('offline') }; import('./scripts/fetch-whisper.mjs')",
    ], { cwd: root, encoding: 'utf8' });
    for (const name of ['whisper-cli.exe', 'whisper.dll', 'ggml.dll', 'ggml-base.dll', 'llama.dll', 'parakeet.dll', 'SDL2.dll']) {
      writeFileSync(join(dir, name), 'x');
    }
    for (const cpu of ['alderlake', 'cannonlake', 'cascadelake', 'haswell', 'icelake', 'sandybridge', 'skylakex', 'sse42', 'x64']) {
      writeFileSync(join(dir, `ggml-cpu-${cpu}.dll`), 'x');
    }
    writeFileSync(join(dir, 'VERSION'), 'b5907\n');
    expect(run().stderr).toContain('offline');
    writeFileSync(join(dir, 'whisper-vad-speech-segments.exe'), 'x');
    expect(run().status).toBe(0);
    writeFileSync(join(dir, 'VERSION'), 'antiga');
    expect(run().stderr).toContain('offline');
    writeFileSync(join(dir, 'VERSION'), 'b5907');
    writeFileSync(join(dir, 'ggml.dll'), '');
    expect(run().stderr).toContain('offline');
  } finally {
    rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
});
