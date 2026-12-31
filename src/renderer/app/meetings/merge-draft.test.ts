import '@angular/compiler';
import { expect, it } from 'vitest';
import { mergeDraft } from './recorder';

const line = (id: string, text: string, partial = '') => ({ id, track: null, at: 0, text, partial });

it('a linha que mudou fica no lugar dela, a nova entra no fim e a que esvaziou sai', () => {
  const before = [line('a', 'Bom dia'), line('b', '', 'talvez')];
  expect(mergeDraft(before, [line('a', 'Bom dia a todos'), line('c', 'Vamos lá'), line('b', '')])).toEqual([
    line('a', 'Bom dia a todos'),
    line('c', 'Vamos lá'),
  ]);
});
