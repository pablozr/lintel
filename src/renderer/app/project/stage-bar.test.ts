import { expect, it } from 'vitest';
import type { StageStatus, StageSummary } from '../../../shared/contracts';
import { barView, type BarState } from './stage-bar';

const approval = { version: 3, by: 'Ana', date: '2026-12-29T12:00:00Z' };

const after = (status: StageStatus, behind = false): StageSummary => ({ id: 'arquitetura', label: 'Arquitetura', status, behind });

function state(over: Partial<BarState> = {}): BarState {
  return {
    stage: 'requisitos',
    behind: false,
    next: after('nao-iniciada'),
    status: 'esperando-voce',
    hasDocument: true,
    approval: null,
    verification: null,
    recording: false,
    comments: 0,
    busy: false,
    ...over,
  };
}

const text = (over: Partial<BarState>) => {
  const view = barView(state(over))!;
  return [view.strong, view.rest].filter(Boolean).join(' | ');
};

it('para revisar: diz o próximo passo e oferece Aprovar em destaque', () => {
  expect(text({})).toBe('Leia e aprove | O agente gera a arquitetura em seguida.');
  expect(text({ next: after('desatualizada') })).toBe('Leia e aprove | O agente atualiza a arquitetura em seguida.');
  expect(text({ next: after('esperando-voce') })).toBe('Leia e aprove | Depois, siga para a Arquitetura.');
  expect(text({ next: after('esperando-voce', true) })).toBe('Leia e aprove | O agente atualiza a arquitetura em seguida.');
  // Esta versão é mais velha que a etapa anterior: aprovar não começa a seguinte, e a barra não promete.
  expect(text({ behind: true })).toBe('Leia e aprove | Depois, siga para a Arquitetura.');
  expect(barView(state())).toMatchObject({ tone: 'revisar', approve: { disabled: false, primary: true }, retry: false });
  expect(text({ stage: 'roadmap', next: undefined })).toBe('Leia e aprove | Depois, entregue aos devs.');
});

it('com comentários por enviar, Aprovar perde o destaque', () => {
  expect(text({ comments: 2 })).toBe('Há 2 comentários por enviar | Envie antes de aprovar: o agente gera a arquitetura em seguida.');
  expect(text({ comments: 2, next: after('aprovada') })).toBe('Há 2 comentários por enviar | Envie antes de aprovar.');
  expect(barView(state({ comments: 1 }))?.approve).toEqual({ disabled: false, primary: false });
});

it('aprovada: diz quem aprovou, o que dá para fazer e não oferece Aprovar', () => {
  const view = barView(state({ status: 'aprovada', approval }))!;
  expect(view.strong).toContain('Aprovada por Ana, ');
  expect(view.rest).toBe('Agora dá para gerar a arquitetura.');
  expect(view).toMatchObject({ tone: 'feita', approve: null });
  expect(barView(state({ status: 'aprovada', approval, next: after('aprovada') }))?.rest).toBe('');
  expect(barView(state({ stage: 'roadmap', next: undefined, status: 'aprovada', approval }))?.rest).toBe(
    'O projeto está pronto para os devs.',
  );
});

it('desatualizada: avisa o que mudou e não oferece aprovar a mesma versão', () => {
  expect(text({ status: 'desatualizada', approval })).toBe(
    'Uma etapa anterior mudou | Ana aprovou antes disso. Atualize o documento e aprove de novo.',
  );
  expect(barView(state({ status: 'desatualizada', approval }))).toMatchObject({ tone: 'velha', approve: null });
});

it('durante a conferência das aprovações, Aprovar fica desligado', () => {
  expect(barView(state({ verification: 'checking' }))).toMatchObject({
    strong: 'Conferindo aprovações…',
    approve: { disabled: true },
    retry: false,
  });
  for (const verification of ['slow', 'failed'] as const)
    expect(barView(state({ verification }))).toMatchObject({ approve: { disabled: true }, retry: true });
});

it('enquanto grava a aprovação, Aprovar não aceita outro clique', () => {
  expect(barView(state({ busy: true }))?.approve?.disabled).toBe(true);
});

it('sem documento não há barra', () => {
  expect(barView(state({ hasDocument: false }))).toBeNull();
});

it('gravando uma reunião, a Reunião fica sem barra; as outras etapas não mudam', () => {
  expect(barView(state({ stage: 'reunioes', next: after('nao-iniciada'), recording: true }))).toBeNull();
  expect(barView(state({ recording: true }))).not.toBeNull();
});

it('o campo pergunta pela etapa da barra, que pode ser uma consultada', () => {
  expect(barView(state({ stage: 'ata' }))?.ask).toBe('Quem aprovou a Ata?');
  expect(barView(state({ stage: 'roadmap', next: undefined }))?.ask).toBe('Quem aprovou o Roadmap?');
});
