import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/**/*.test.ts', 'test/**/*.test.ts', 'evals/**/*.test.ts'],
    environment: 'node',
    // Os testes de git abrem dezenas de processos; no Windows, com os workers em paralelo, 5 s não bastam.
    testTimeout: 20_000,
  },
});
