import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/**/*.test.ts', 'test/**/*.test.ts', 'evals/**/*.test.ts'],
    environment: 'node',
    // Os testes de git abrem dezenas de processos; no Windows, com os workers em paralelo e a máquina ocupada, 20 s já não bastaram.
    testTimeout: 60_000,
  },
});
