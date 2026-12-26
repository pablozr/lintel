import { expect, it } from 'vitest';
import { taskWaves } from './roadmap';

const task = (id: string, ...dependsOn: string[]) => ({ id, task: id, dependsOn });

it('preserva a ordem da fase e separa ciclos e seus dependentes de IDs desconhecidos', () => {
  const tasks = [
    task('C', 'B'), task('D', 'A'), task('A'), task('B', 'externa'), task('E', 'C', 'C', 'A'),
    task('F', 'G'), task('G', 'F'), task('H', 'F'),
  ];
  expect(taskWaves(tasks)).toEqual({
    waves: [tasks.slice(2, 4), tasks.slice(0, 2), [tasks[4]]],
    stuck: tasks.slice(5),
  });
});

it('um ID duplicado não libera outra dependência ainda pendente', () => {
  const tasks = [task('A'), task('A'), task('B', 'A', 'C'), task('C', 'C')];
  expect(taskWaves(tasks)).toEqual({ waves: [tasks.slice(0, 2)], stuck: tasks.slice(2) });
});
