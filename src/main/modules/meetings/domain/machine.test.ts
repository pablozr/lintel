import { describe, expect, it } from 'vitest';
import { planWork, type MachineInfo } from './machine';

const pc = (over: Partial<MachineInfo> = {}): MachineInfo => ({ cpus: 8, memoryGb: 16, onBattery: false, gpus: [], ...over });
const bench = (small: number) => ({ model: 'parakeet', live: small <= 0.15, rtf: { small }, measuredAt: '2026-12-18T00:00:00.000Z' });

describe('plano de trabalho da máquina', () => {
  it('no notebook de 8 threads, deixa um núcleo livre e põe a diarização ao lado com um terço', () => {
    expect(planWork(pc(), null)).toEqual({ tier: 'normal', transcribeThreads: 5, diarizeThreads: 2, parallel: true });
    expect(planWork(pc({ cpus: 12 }), bench(0.1))).toEqual({ tier: 'normal', transcribeThreads: 7, diarizeThreads: 4, parallel: true });
    expect(planWork(pc({ cpus: 24 }), null)).toEqual({ tier: 'normal', transcribeThreads: 8, diarizeThreads: 4, parallel: true });
  });

  it('na bateria, trabalha com metade dos núcleos', () => {
    expect(planWork(pc({ onBattery: true }), null)).toEqual({ tier: 'normal', transcribeThreads: 3, diarizeThreads: 1, parallel: true });
  });

  it('na máquina fraca, uma etapa depois da outra, cada uma com tudo o que sobra', () => {
    expect(planWork(pc({ cpus: 4 }), null)).toEqual({ tier: 'fraco', transcribeThreads: 3, diarizeThreads: 3, parallel: false });
    expect(planWork(pc({ memoryGb: 7.8 }), null)).toMatchObject({ tier: 'fraco', parallel: false });
    expect(planWork(pc(), bench(0.45))).toMatchObject({ tier: 'fraco', transcribeThreads: 7, diarizeThreads: 4, parallel: false });
    expect(planWork(pc({ cpus: 2, onBattery: true }), null)).toEqual({ tier: 'fraco', transcribeThreads: 1, diarizeThreads: 1, parallel: false });
  });

  it('só corre em paralelo com 3 núcleos ou mais para dividir', () => {
    expect(planWork(pc({ cpus: 6, onBattery: true }), null)).toEqual({ tier: 'normal', transcribeThreads: 2, diarizeThreads: 1, parallel: true });
    expect(planWork(pc({ cpus: 5, onBattery: true }), null)).toEqual({ tier: 'normal', transcribeThreads: 2, diarizeThreads: 2, parallel: false });
  });
});
