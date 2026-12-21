import { describe, expect, it } from 'vitest';
import { planWork, type MachineInfo } from './machine';

/** Um notebook de 8 threads: 4 núcleos físicos com SMT. */
const pc = (over: Partial<MachineInfo> = {}): MachineInfo => ({ cpus: 8, cores: 4, memoryGb: 16, onBattery: false, gpus: [], ...over });
const bench = (small: number) => ({ model: 'parakeet', live: small <= 0.15, rtf: { small }, measuredAt: '2026-12-18T00:00:00.000Z' });

describe('plano de trabalho da máquina', () => {
  it('conta núcleos físicos, deixa um livre e põe a diarização ao lado com um terço', () => {
    expect(planWork(pc(), null)).toEqual({ tier: 'normal', transcribeThreads: 2, diarizeThreads: 1, parallel: true });
    expect(planWork(pc({ cpus: 12, cores: 6 }), bench(0.1))).toEqual({ tier: 'normal', transcribeThreads: 3, diarizeThreads: 2, parallel: true });
    expect(planWork(pc({ cpus: 16, cores: 8 }), null)).toEqual({ tier: 'normal', transcribeThreads: 5, diarizeThreads: 2, parallel: true });
    expect(planWork(pc({ cpus: 32, cores: 16 }), null)).toEqual({ tier: 'normal', transcribeThreads: 8, diarizeThreads: 4, parallel: true });
  });

  it('sem SMT, cada núcleo lógico é um físico', () => {
    expect(planWork(pc({ cpus: 8, cores: 8 }), null)).toEqual({ tier: 'normal', transcribeThreads: 5, diarizeThreads: 2, parallel: true });
  });

  it('na bateria, trabalha com metade dos núcleos físicos', () => {
    expect(planWork(pc({ cpus: 16, cores: 8, onBattery: true }), null)).toEqual({ tier: 'normal', transcribeThreads: 3, diarizeThreads: 1, parallel: true });
  });

  it('na máquina fraca, uma etapa depois da outra, cada uma com tudo o que sobra', () => {
    expect(planWork(pc({ cpus: 4, cores: 4 }), null)).toEqual({ tier: 'fraco', transcribeThreads: 3, diarizeThreads: 3, parallel: false });
    expect(planWork(pc({ cpus: 4, cores: 2 }), null)).toEqual({ tier: 'fraco', transcribeThreads: 1, diarizeThreads: 1, parallel: false });
    expect(planWork(pc({ memoryGb: 7.8 }), null)).toMatchObject({ tier: 'fraco', parallel: false });
    expect(planWork(pc({ cpus: 12, cores: 6 }), bench(0.45))).toMatchObject({ tier: 'fraco', transcribeThreads: 5, diarizeThreads: 4, parallel: false });
  });

  it('só corre em paralelo com 3 núcleos ou mais para dividir', () => {
    expect(planWork(pc({ onBattery: true }), null)).toEqual({ tier: 'normal', transcribeThreads: 2, diarizeThreads: 2, parallel: false });
    expect(planWork(pc({ cpus: 12, cores: 6, onBattery: true }), null)).toEqual({ tier: 'normal', transcribeThreads: 2, diarizeThreads: 1, parallel: true });
  });
});
