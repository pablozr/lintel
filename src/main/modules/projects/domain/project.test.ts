import { describe, expect, it } from 'vitest';
import { folderNameFor, InvalidProjectName, normalizeName } from './project';

describe('folderNameFor', () => {
  it('tira acento, troca espaço por hífen e deixa minúsculo', () => {
    expect(folderNameFor('Portal do Cliente — Fase 2')).toBe('portal-do-cliente-fase-2');
    expect(folderNameFor('Ação Rápida')).toBe('acao-rapida');
  });

  it('usa "projeto" quando o nome não tem letra nem número', () => {
    expect(folderNameFor('***')).toBe('projeto');
  });
});

describe('normalizeName', () => {
  it('junta espaços repetidos e tira os das pontas', () => {
    expect(normalizeName('  Portal   novo ')).toBe('Portal novo');
  });

  it('recusa nome vazio', () => {
    expect(() => normalizeName('   ')).toThrow(InvalidProjectName);
  });
});
