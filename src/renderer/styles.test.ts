import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

it('com movimento reduzido nada passa por transição: qualquer duração acima de zero atrasa até a largura', () => {
  const css = readFileSync(join(import.meta.dirname, 'styles.css'), 'utf8');
  const reduced = /@media \(prefers-reduced-motion: reduce\) \{\s*\*,[^{]*\{([^}]*)\}/.exec(css)![1]!;
  expect(reduced).toMatch(/transition-duration: 0s !important;/);
});
