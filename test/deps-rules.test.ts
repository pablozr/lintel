import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

describe('regras da ADR-0004 no dependency-cruiser', () => {
  it('falha com domain importando electron e com import que fura o index.ts', () => {
    const run = spawnSync(
      process.execPath,
      ['node_modules/dependency-cruiser/bin/dependency-cruiser.mjs', 'test/fixtures/deps/src', '--config', '.dependency-cruiser.cjs'],
      { encoding: 'utf8' },
    );
    const output = run.stdout + run.stderr;
    expect(run.status).not.toBe(0);
    expect(output).toContain('domain-e-usecases-sem-infra');
    expect(output).toContain('modulo-so-pelo-index');
  }, 60_000);
});
