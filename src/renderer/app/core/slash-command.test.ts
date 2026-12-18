import { describe, expect, it } from 'vitest';
import type { SkillInfo } from '../../../shared/contracts';
import { slashCommand } from './slash-command';

const SKILLS: SkillInfo[] = [
  { name: 'ata', description: '', stages: ['ata'] },
  { name: 'pendencias', description: '', stages: ['ata'] },
];

describe('slashCommand', () => {
  it('roda a skill do comando com o resto do texto', () => {
    expect(slashCommand('/pendencias só as da Ana', 'ata', SKILLS)).toEqual({ skill: 'pendencias', text: 'só as da Ana' });
  });

  it('sem texto depois do comando, manda o pedido padrão', () => {
    expect(slashCommand('  /pendencias ', 'ata', SKILLS)).toEqual({ skill: 'pendencias', text: 'Rode a skill pendencias.' });
  });

  it('comando que a etapa não tem fica como texto, na skill escolhida', () => {
    expect(slashCommand('/arquitetura agora', 'ata', SKILLS)).toEqual({ skill: 'ata', text: '/arquitetura agora' });
    expect(slashCommand('Gere a ata', 'ata', SKILLS)).toEqual({ skill: 'ata', text: 'Gere a ata' });
  });
});
