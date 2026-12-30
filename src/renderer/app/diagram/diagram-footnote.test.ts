import { describe, expect, it } from 'vitest';
import { footnoteBox } from './diagram-footnote';

const note = `Em “mais 40”: ${Array.from({ length: 40 }, (_, i) => `Serviço de cobrança ${i + 1}`).join(', ')}.`;

describe('footnoteBox', () => {
  it('quebra a nota comprida sem cortar nada e aumenta o desenho', () => {
    const box = footnoteBox(note, { width: 900, height: 500 });
    expect(box.lines.join(' ')).toBe(note);
    expect(box.lines.length).toBeGreaterThan(3);
    expect(box.width).toBe(900);
    expect(box.height).toBeGreaterThan(500 + box.lines.length * 15);
    expect(box.top).toBeGreaterThan(500);
  });

  it('alarga um desenho estreito, inclusive por um nome sem espaços', () => {
    expect(footnoteBox('Em “mais 1”: A.', { width: 200, height: 100 }).width).toBe(640);
    const long = 'x'.repeat(200);
    expect(footnoteBox(long, { width: 200, height: 100 }).width).toBeGreaterThan(200 * 7);
  });

  it('não corta nomes em chinês, japonês ou coreano, que ocupam 12px por letra', () => {
    const names = Array.from({ length: 9 }, (_, i) => `支付网关服务系统 ${i + 1}`).join(', ');
    const box = footnoteBox(names, { width: 763, height: 500 });
    // Só as letras de largura cheia: já basta para passar da borda.
    const wide = box.lines.map((l) => box.x + (l.match(/\p{Script=Han}/gu)?.length ?? 0) * 12);
    expect(Math.max(...wide)).toBeLessThanOrEqual(box.width);
  });
});
