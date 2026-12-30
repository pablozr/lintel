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
});
