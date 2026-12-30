import { describe, expect, it } from 'vitest';
import {
  approvalTagName,
  approverOf,
  earlierPaths,
  InvalidApprover,
  latestApprovals,
  nextApprovalVersion,
  normalizeApprover,
  parseApprovalTag,
  stageStatus,
  withApprovals,
  type ApprovalTag,
} from './approval';

const tag = (stage: ApprovalTag['stage'], version: number, commit = `c${version}`): ApprovalTag => ({
  stage,
  version,
  commit,
  by: 'Marina',
  date: '2026-12-18T10:00:00-03:00',
});

describe('tags de aprovação', () => {
  it('lê e escreve o nome da tag', () => {
    expect(approvalTagName('requisitos', 2)).toBe('requisitos-aprovado-v2');
    expect(parseApprovalTag('requisitos-aprovado-v12')).toEqual({ stage: 'requisitos', version: 12 });
    expect(parseApprovalTag('desconhecida-aprovado-v1')).toBeNull();
    expect(parseApprovalTag('v0.0.4')).toBeNull();
  });

  it('acha quem aprovou e recusa nome vazio', () => {
    expect(approverOf('Aprovado por Marina (Financeiro)\n')).toBe('Marina (Financeiro)');
    expect(approverOf('ok do cliente')).toBe('ok do cliente');
    expect(normalizeApprover('  Marina   Souza ')).toBe('Marina Souza');
    expect(() => normalizeApprover('  ')).toThrow(InvalidApprover);
  });

  it('pega a maior versão de cada etapa', () => {
    const tags = [tag('ata', 1), tag('ata', 3), tag('ata', 2), tag('requisitos', 1)];
    expect(latestApprovals(tags).get('ata')?.version).toBe(3);
    expect(nextApprovalVersion(tags, 'ata')).toBe(4);
    expect(nextApprovalVersion(tags, 'arquitetura')).toBe(1);
  });

  it('as etapas anteriores seguem a ordem do fluxo', () => {
    expect(earlierPaths('reunioes')).toEqual([]);
    expect(earlierPaths('requisitos')).toEqual(['reunioes', 'ata']);
  });
});

describe('stageStatus', () => {
  it('aprovada até uma etapa anterior mudar', () => {
    expect(stageStatus('nao-iniciada', { ownChanged: false, earlierChanged: false })).toBe('aprovada');
    expect(stageStatus('nao-iniciada', { ownChanged: false, earlierChanged: true })).toBe('desatualizada');
  });

  it('a etapa mudou depois da aprovação: espera uma aprovação nova', () => {
    expect(stageStatus('aprovada', { ownChanged: true, earlierChanged: false })).toBe('esperando-voce');
  });

  it('sem aprovação, não sobra estado de aprovada no índice', () => {
    expect(stageStatus('aprovada', null)).toBe('nao-iniciada');
    expect(stageStatus('desatualizada', null)).toBe('nao-iniciada');
  });

  it('sem aprovação, o documento pronto espera a primeira; sem documento, a etapa não começou', () => {
    expect(stageStatus('nao-iniciada', null, true)).toBe('esperando-voce');
    expect(stageStatus('esperando-voce', null, false)).toBe('nao-iniciada');
  });
});

describe('withApprovals', () => {
  it('separa as aprovações por commit e etapa e mantém a primeira em caso de empate', () => {
    const versions = [
      { hash: 'c2', date: 'd2', message: 'ata: corrige' },
      { hash: 'c1', date: 'd1', message: 'ata: cria' },
    ];
    const tags = [
      tag('ata', 4, 'c1'),
      tag('ata', 5, 'c2'),
      tag('ata', 2, 'c1'),
      { ...tag('ata', 4, 'c1'), by: 'Ana' },
      tag('requisitos', 7, 'c2'),
    ];
    const marked = withApprovals(versions, tags, 'ata');
    expect(marked.map((v) => [v.hash, v.approval?.version, v.approval?.by])).toEqual([
      ['c2', 5, 'Marina'],
      ['c1', 4, 'Marina'],
    ]);
  });

  it('marca a versão com a aprovação mais nova que cai nela', () => {
    const versions = [
      { hash: 'c2', date: 'd2', message: 'requisitos: corrige' },
      { hash: 'c1', date: 'd1', message: 'requisitos: cria' },
    ];
    const marked = withApprovals(versions, [tag('requisitos', 1, 'c1'), tag('requisitos', 2, 'c1'), tag('ata', 1, 'c2')], 'requisitos');
    expect(marked[0]?.approval).toBeUndefined();
    expect(marked[1]?.approval).toEqual({ version: 2, by: 'Marina', date: '2026-12-18T10:00:00-03:00' });
  });
});
