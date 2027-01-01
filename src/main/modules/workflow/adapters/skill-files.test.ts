import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SkillFiles } from './skill-files';

describe('skill estresse', () => {
  // `[]` impede a skill de rodar no app até a tela existir (ADR-0051). Sem o campo, ela valeria em todas as etapas.
  it('não pertence a nenhuma etapa', () => {
    expect(new SkillFiles(join(__dirname, '..', 'skills')).get('estresse')?.stages).toEqual([]);
  });
});
