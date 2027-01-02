import { describe, expect, it } from 'vitest';
import type { ChatMessage } from '../../../../shared/contracts';
import { buildHandoff } from './handoff';
import { isInScope, runScope, splitByScope, toProjectPath, WRITE_SCOPES } from './write-scope';

describe('escopo de escrita', () => {
  it('aceita a pasta da etapa e os arquivos soltos dela, e recusa o resto', () => {
    expect(isInScope('ata/eco.md', WRITE_SCOPES.ata)).toBe(true);
    expect(isInScope('ata\\sub\\x.md', WRITE_SCOPES.ata)).toBe(true);
    expect(isInScope('./ata/x.md', WRITE_SCOPES.ata)).toBe(true);
    expect(isInScope('ata/../fora.md', WRITE_SCOPES.ata)).toBe(false);
    expect(isInScope('atas/x.md', WRITE_SCOPES.ata)).toBe(false);
    expect(isInScope('AGENTS.md', WRITE_SCOPES.roadmap)).toBe(true);
    expect(isInScope('AGENTS.md.bak', WRITE_SCOPES.roadmap)).toBe(false);
    expect(splitByScope(['ata/a.md', 'fora.md'], WRITE_SCOPES.ata)).toEqual({ inside: ['ata/a.md'], outside: ['fora.md'] });
  });

  it('a prova de estresse só escreve o arquivo dos cartões', () => {
    const scope = runScope('requisitos', 'estresse');
    expect(isInScope('projeto/estresse.yaml', scope)).toBe(true);
    for (const path of ['projeto/respostas-estresse.yaml', 'requisitos/requisitos.yaml', 'requisitos/estresse.yaml', 'projeto/estresse.yaml.bak', 'projeto/estresse.yaml/x'])
      expect(isInScope(path, scope), path).toBe(false);
    expect(isInScope('projeto/respostas-estresse.yaml', runScope('requisitos', 'requisitos'))).toBe(false);
  });

  it('converte caminho absoluto do provedor em relativo ao projeto', () => {
    expect(toProjectPath('C:\\Projetos\\Portal\\ata\\eco.md', 'c:/projetos/portal')).toBe('ata/eco.md');
    expect(toProjectPath('ata/eco.md', 'C:/Projetos/Portal')).toBe('ata/eco.md');
    expect(toProjectPath('C:/Outro/x.md', 'C:/Projetos/Portal')).toBe('C:/Outro/x.md');
  });
});

describe('buildHandoff', () => {
  const message = (role: ChatMessage['role'], text: string): ChatMessage => ({
    id: text,
    role,
    provider: 'claude',
    text,
    createdAt: '2026-12-17',
    runId: null,
    tools: [],
    files: [],
    diff: null,
    commit: null,
    thinking: null,
    model: null,
  });

  it('leva a conversa, os arquivos da etapa e o último pedido', () => {
    const prompt = buildHandoff({
      from: 'claude',
      history: [message('voce', 'o cliente se chama ACME'), message('agente', 'Anotado: ACME.')],
      stageFiles: ['ata/ata.md'],
      request: 'qual o nome do cliente?',
    });
    expect(prompt).toContain('o cliente se chama ACME');
    expect(prompt).toContain('Anotado: ACME.');
    expect(prompt).toContain('ata/ata.md');
    expect(prompt.trimEnd().endsWith('qual o nome do cliente?')).toBe(true);
  });

  it('corta mensagens longas e conversas compridas', () => {
    const history = Array.from({ length: 30 }, (_, i) => message('voce', `msg-${i} ${'x'.repeat(3000)}`));
    const prompt = buildHandoff({ from: null, history, stageFiles: [], request: 'e agora?' });
    expect(prompt).not.toContain('msg-9 ');
    expect(prompt).toContain('msg-29');
    expect(prompt.length).toBeLessThan(20 * 1600 + 2000);
  });
});
