import { describe, expect, it } from 'vitest';
import { detectLeak, hasSound, needsEchoCancel, referenceShiftMs } from './echo';
import { echoOf, pcm, RATE, speechLike } from './test-signals';

describe('vazamento', () => {
  const system = speechLike(32, 1);
  const user = speechLike(32, 2);

  it('acha o som da chamada no microfone e o atraso dele', () => {
    const check = detectLeak(pcm(user, echoOf(system, 120, 0.1)), pcm(system));
    expect(check?.leak).toBe(true);
    expect(check?.delayMs).toBe(120);
  });

  it('acha mesmo com o eco 30 dB abaixo da voz do usuário', () => {
    const check = detectLeak(pcm(user, echoOf(system, 250, 0.03)), pcm(system));
    expect(check?.leak).toBe(true);
    expect(check?.delayMs).toBe(250);
  });

  it('de fone, o microfone só tem o usuário: sem vazamento', () => {
    const check = detectLeak(pcm(user), pcm(system));
    expect(check?.leak).toBe(false);
    expect(check?.correlation).toBeLessThan(0.1);
  });

  it('a janela começa no primeiro som da chamada', () => {
    const late = speechLike(80, 3, 40);
    const check = detectLeak(pcm(speechLike(80, 4), echoOf(late, 80, 0.1)), pcm(late));
    expect(check).toMatchObject({ leak: true, delayMs: 80 });
  });

  it('sem som da chamada não julga', () => {
    expect(detectLeak(pcm(user), new Int16Array(user.length))).toBeNull();
    // Uma notificação de 1 s não basta.
    const ping = new Float32Array(32 * RATE).fill(0.2, RATE, 2 * RATE);
    expect(detectLeak(pcm(user), pcm(ping))).toBeNull();
  });

  it('separa som de silêncio', () => {
    expect(hasSound(new Int16Array(RATE))).toBe(false);
    expect(hasSound(pcm(speechLike(1, 5)))).toBe(true);
  });
});

describe('quando cancelar o eco', () => {
  it('sem fone sempre; de fone, só com vazamento', () => {
    const leak = { leak: true, delayMs: 120, correlation: 0.8 };
    const clean = { leak: false, delayMs: 300, correlation: 0.1 };
    expect(needsEchoCancel(false, null)).toBe(true);
    expect(needsEchoCancel(true, clean)).toBe(false);
    expect(needsEchoCancel(true, null)).toBe(false);
    expect(needsEchoCancel(true, leak)).toBe(true);
  });

  it('adianta a referência só com o atraso medido de verdade', () => {
    expect(referenceShiftMs({ leak: true, delayMs: 120, correlation: 0.8 })).toBe(100);
    expect(referenceShiftMs({ leak: true, delayMs: 10, correlation: 0.8 })).toBe(0);
    expect(referenceShiftMs({ leak: false, delayMs: 300, correlation: 0.1 })).toBe(0);
    expect(referenceShiftMs(null)).toBe(0);
  });
});
