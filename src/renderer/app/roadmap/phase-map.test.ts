import '@angular/compiler';
import { expect, it } from 'vitest';
import type { RoadmapPhase } from '../../../shared/contracts';
import { phaseList, taskCount } from './phase-map';

it('escreve as fases que uma espera numa frase', () => {
  expect([phaseList([], 'da'), phaseList([1], 'da'), phaseList([1, 1], 'da'), phaseList([1, 3], 'da'), phaseList([1, 2, 3], 'a')]).toEqual(['', 'da 1', 'da 1', 'da 1 e da 3', 'a 1, a 2 e a 3']);
});

it('conta as tarefas de todas as ondas', () => {
  const phase = (...waves: number[]) => ({ waves: waves.map((n) => Array.from({ length: n }, () => ({}))) }) as unknown as RoadmapPhase;
  expect([taskCount(phase()), taskCount(phase(1)), taskCount(phase(2, 1))]).toEqual(['0 tarefas', '1 tarefa', '3 tarefas']);
});
