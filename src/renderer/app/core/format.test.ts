import { describe, expect, it } from 'vitest';
import { STAGES, type StageStatus, type StageSummary } from '../../../shared/contracts';
import { parseMarkdown } from '../../../shared/markdown';
import { documentLabel, formatDate, humanDate, humanizeMeetingIds, initial, landingStage, stageMark, stageNote, meetingBefore, meetingName, meetingStart, ringStates, standing } from './format';

describe('initial', () => {
  it('não corta emoji nem acento', () => {
    expect(initial('Loja')).toBe('L');
    expect(initial('🚀 Foguete')).toBe('🚀');
    expect(initial('👩‍💻 Time')).toBe('👩‍💻');
    expect(initial('🇧🇷 Brasil')).toBe('🇧🇷');
    expect(initial('E\u0301poca')).toBe('E\u0301');
  });

  it('ignora espaço no começo e troca o nome vazio por um ponto', () => {
    expect(initial('  ata')).toBe('a');
    expect(initial('   ')).toBe('·');
  });
});

describe('meetingBefore', () => {
  it('acha a reunião citada antes do tempo na origem de um requisito', () => {
    const [block] = parseMarkdown('**Origem:** Marina, reunião 2026-12-17-1430-2 `12:34` e depois `13:00`');
    if (block?.kind !== 'paragraph') throw new Error('esperava parágrafo');
    const clock = block.inline.findIndex((p) => p.text === '12:34');
    expect(meetingBefore(block.inline, clock)).toBe('2026-12-17-1430-2');
    expect(meetingBefore(block.inline, block.inline.length - 1)).toBe('2026-12-17-1430-2');
    expect(meetingBefore(block.inline, 0)).toBeNull();
  });
});

const NOW = new Date(2026, 11, 18, 10, 0);

describe('humanDate', () => {
  it('diz hoje e ontem com a hora', () => {
    expect(humanDate(new Date(2026, 11, 18, 0, 2), NOW)).toBe('hoje, 00:02');
    expect(humanDate(new Date(2026, 11, 17, 23, 58), NOW)).toBe('ontem, 23:58');
  });

  it('mostra dia e mês curto no ano corrente e o ano nos outros', () => {
    expect(humanDate(new Date(2026, 11, 1, 9, 5), NOW)).toBe('1 de dez., 09:05');
    expect(humanDate(new Date(2026, 4, 3, 14, 30), NOW)).toBe('3 de maio, 14:30');
    expect(humanDate(new Date(2025, 11, 17, 8, 0), NOW)).toBe('17 de dez. de 2025, 08:00');
  });
});

describe('formatDate', () => {
  it('lê ISO e devolve o que não é data como veio', () => {
    expect(formatDate(new Date(2026, 11, 17, 14, 30).toISOString(), NOW)).toBe('ontem, 14:30');
    expect(formatDate('sem data', NOW)).toBe('sem data');
  });
});

describe('reuniões', () => {
  it('lê a hora do id da pasta', () => {
    expect(meetingStart('2026-12-17-2358')).toEqual(new Date(2026, 11, 17, 23, 58));
    expect(meetingStart('2026-12-17-2358-2')).toEqual(new Date(2026, 11, 17, 23, 58));
    expect(meetingStart('reuniao')).toBeNull();
  });

  it('dá nome humano à reunião, com o número da cópia do mesmo minuto', () => {
    expect(meetingName('2026-12-18-0002', NOW)).toBe('hoje, 00:02');
    expect(meetingName('2026-12-17-2358-2', NOW)).toBe('ontem, 23:58 (2)');
    expect(meetingName('outra', NOW)).toBe('outra');
  });

  it('troca o id no meio do texto', () => {
    expect(humanizeMeetingIds('Notas da reunião 2026-12-18-0002', NOW)).toBe('Notas da reunião de hoje, 00:02');
    expect(humanizeMeetingIds('Áudio 2026-12-01-0905 apagado', NOW)).toBe('Áudio 1 de dez., 09:05 apagado');
    expect(humanizeMeetingIds('Agenda online', NOW)).toBe('Agenda online');
  });
});

describe('documentLabel', () => {
  it('nomeia os arquivos da reunião pela data', () => {
    expect(documentLabel('2026-12-18-0002/notas.md', NOW)).toBe('Notas · hoje, 00:02');
    expect(documentLabel('2026-12-17-2358/transcricao.md', NOW)).toBe('Transcrição · ontem, 23:58');
    expect(documentLabel('2026-12-17-2358.md', NOW)).toBe('ontem, 23:58');
  });

  it('nomeia os outros pelo nome do arquivo', () => {
    expect(documentLabel('requisitos.md', NOW)).toBe('Requisitos');
    expect(documentLabel('regras-de-negocio.md', NOW)).toBe('Regras de negocio');
    expect(documentLabel('adr/0001-banco-unico.md', NOW)).toBe('ADR 0001: banco unico');
    expect(documentLabel('adr/README.md', NOW)).toBe('Índice das ADRs');
    expect(documentLabel('fase-2-avisos-por-e-mail.md', NOW)).toBe('Fase 2: avisos por e mail');
    expect(documentLabel('AGENTS.md', NOW)).toBe('AGENTS.md');
  });
});

/** As cinco etapas, na ordem do fluxo; o que não for dado fica "nao-iniciada". */
function stages(statuses: Partial<Record<StageSummary['id'], StageStatus>> = {}): StageSummary[] {
  return STAGES.map(({ id, label }) => ({ id, label, status: statuses[id] ?? 'nao-iniciada' }));
}

describe('o sinal de cada etapa', () => {
  const marks = (list: StageSummary[]) => list.map((stage) => stageMark(stage, list));

  it('separa o que espera revisão do que ficou desatualizado', () => {
    const list = stages({ ata: 'aprovada', requisitos: 'esperando-voce', arquitetura: 'desatualizada', roadmap: 'rodando' });
    expect(marks(list)).toEqual(['feito', 'feito', 'revisar', 'atualizar', 'rodando']);
  });

  it('a Reunião não tem aprovação: conta como feita quando já há ata; antes disso, fica sem estado', () => {
    expect(marks(stages())).toEqual(['neutro', 'falta', 'falta', 'falta', 'falta']);
    expect(marks(stages({ ata: 'esperando-voce' }))[0]).toBe('feito');
  });

  it('o texto ao lado não diz que a Reunião não começou: pode haver reunião transcrita e ainda sem ata', () => {
    const notes = (list: StageSummary[]) => list.map((stage) => stageNote(stage, list));
    expect(notes(stages())).toEqual(['', 'Não iniciada', 'Não iniciada', 'Não iniciada', 'Não iniciada']);
    expect(notes(stages({ ata: 'aprovada' }))[0]).toBe('Feita');
  });

  it('o anel do projeto aberto marca a primeira etapa que falta, e a Reunião enquanto não há ata', () => {
    expect(ringStates(stages(), true)).toEqual(['atual', '', '', '', '']);
    expect(ringStates(stages(), false)).toEqual(['', '', '', '', '']);
    expect(ringStates(stages({ ata: 'aprovada' }), true)).toEqual(['feito', 'feito', 'atual', '', '']);
    expect(ringStates(stages({ ata: 'esperando-voce' }), true)).toEqual(['feito', 'esperando', '', '', '']);
  });
});

describe('standing', () => {
  it('uma etapa esperando: manda revisar essa etapa, e é ela que abre', () => {
    const found = standing(stages({ ata: 'aprovada', requisitos: 'esperando-voce' }));
    expect(found).toMatchObject({ group: 'espera', phrase: 'Revisar requisitos', action: 'Revisar' });
    expect(found.stage?.id).toBe('requisitos');
  });

  it('várias esperando: a primeira do fluxo', () => {
    const found = standing(stages({ ata: 'aprovada', requisitos: 'esperando-voce', arquitetura: 'desatualizada' }));
    expect(found.phrase).toBe('Revisar requisitos');
    expect(found.stage?.id).toBe('requisitos');
  });

  it('desatualizada pede atualização', () => {
    const found = standing(stages({ ata: 'aprovada', requisitos: 'aprovada', roadmap: 'desatualizada' }));
    expect(found).toMatchObject({ group: 'espera', phrase: 'Atualizar o roadmap', action: 'Atualizar' });
    expect(found.stage?.id).toBe('roadmap');
  });

  it('nenhuma esperando: diz o que falta, pulando a Reunião, que não tem aprovação', () => {
    const found = standing(stages({ ata: 'aprovada' }));
    expect(found).toMatchObject({ group: 'andamento', phrase: 'Faltam os requisitos', action: null });
    expect(found.stage?.id).toBe('requisitos');
  });

  it('etapa rodando fica em andamento', () => {
    expect(standing(stages({ ata: 'rodando' })).phrase).toBe('Ata em andamento');
  });

  it('tudo aprovado: concluído, mesmo com a Reunião sem aprovação', () => {
    const all = stages({ ata: 'aprovada', requisitos: 'aprovada', arquitetura: 'aprovada', roadmap: 'aprovada' });
    expect(standing(all)).toEqual({ group: 'concluido', stage: null, phrase: 'Concluído', action: null });
  });

  it('o projeto abre na etapa que a frase cita; sem a ata, na Reunião', () => {
    const approved = { ata: 'aprovada', requisitos: 'aprovada', arquitetura: 'aprovada', roadmap: 'aprovada' } as const;
    expect(landingStage(stages({ ata: 'aprovada', requisitos: 'esperando-voce' }))).toBe('requisitos');
    expect(landingStage(stages({ ...approved, ata: 'desatualizada' }))).toBe('ata');
    expect(landingStage(stages({ ata: 'aprovada', requisitos: 'aprovada' }))).toBe('arquitetura');
    expect(landingStage(stages())).toBe('reunioes');
    expect(landingStage(stages(approved))).toBe('reunioes');
  });

  it('projeto novo: falta a ata', () => {
    const found = standing(stages());
    expect(found.phrase).toBe('Falta a ata');
    expect(found.stage?.id).toBe('ata');
  });
});
