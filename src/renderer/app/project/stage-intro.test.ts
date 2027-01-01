import { expect, it } from 'vitest';
import type { StageStatus, StageSummary } from '../../../shared/contracts';
import { blockedBy } from './stage-intro';

const stages = (ata: StageStatus, requisitos: StageStatus = 'nao-iniciada'): StageSummary[] => [
  { id: 'reunioes', label: 'Reunião', status: 'nao-iniciada', behind: false },
  { id: 'ata', label: 'Ata', status: ata, behind: false },
  { id: 'requisitos', label: 'Requisitos', status: requisitos, behind: false },
];

it('a etapa vazia aponta a anterior que falta aprovar', () => {
  expect(blockedBy(stages('esperando-voce'), 'requisitos')?.id).toBe('ata');
  expect(blockedBy(stages('desatualizada'), 'requisitos')?.id).toBe('ata');
  expect(blockedBy(stages('aprovada'), 'requisitos')).toBeNull();
});

it('a Reunião não tem aprovação: nunca segura a Ata, e não há nada antes dela', () => {
  expect(blockedBy(stages('nao-iniciada'), 'ata')).toBeNull();
  expect(blockedBy(stages('nao-iniciada'), 'reunioes')).toBeNull();
});
