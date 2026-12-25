import { Injector, runInInjectionContext } from '@angular/core';
import { expect, it } from 'vitest';
import type { LintelApi, ProjectSummary } from '../../../shared/contracts';
import { LINTEL_API } from './api';
import { Workspace } from './workspace';

/** Um main que só responde ao `open` quando o teste manda, na ordem que ele quiser. */
function setup() {
  const answers: (() => void)[] = [];
  const open = (id: string) => new Promise<ProjectSummary>((resolve) => answers.push(() => resolve({ id, stages: [] } as unknown as ProjectSummary)));
  const api = { projects: { open } } as unknown as LintelApi;
  const injector = Injector.create({ providers: [{ provide: LINTEL_API, useValue: api }] });
  return { ws: runInInjectionContext(injector, () => new Workspace()), answers };
}

it('em dois cliques rápidos, vale a última etapa, mesmo que a primeira responda depois', async () => {
  const { ws, answers } = setup();
  const clicks = [ws.open('p1', 'ata'), ws.open('p1', 'reunioes')];
  answers[1]!();
  answers[0]!();
  await Promise.all(clicks);
  expect(ws.view()).toEqual({ kind: 'projeto', id: 'p1', stage: 'reunioes' });
});

it('a resposta atrasada não tira a pessoa das configurações', async () => {
  const { ws, answers } = setup();
  const click = ws.open('p1', 'ata');
  ws.show({ kind: 'configuracoes' });
  answers[0]!();
  await click;
  expect(ws.view()).toEqual({ kind: 'configuracoes' });
});
