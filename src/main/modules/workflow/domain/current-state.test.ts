import { describe, expect, it } from 'vitest';
import { checkCurrentState, codeBlockReason, nameResidue } from './current-state';

const files = ['src/api.ts', 'src/db.ts'];
const diagram = 'flowchart LR\n  api["API"]:::service\n  db["Banco"]:::db\n  api -->|"grava"| db\n';
const summary = '# Estado atual\n\n## api — API\n\n- `src/api.ts`\n\n## db\n\n- `codigo/src/db.ts`: esquema\n';

describe('checagem do estado atual', () => {
  it('aceita o diagrama válido com toda caixa apoiada em arquivo que existe', () => {
    expect(checkCurrentState(diagram, summary, files)).toEqual([]);
  });

  it('cobra os dois arquivos', () => {
    expect(checkCurrentState(null, null, files)).toEqual(['Falta o arquivo atual/diagrama.mmd.', 'Falta o arquivo atual/resumo.md.']);
  });

  it('cobra caixa sem arquivo, arquivo que não existe na cópia e diagrama inválido', () => {
    const problems = checkCurrentState(`${diagram}  fila["Fila"]:::queue\n  isto não é mermaid\n`, summary.replace('src/api.ts', 'src/outro.ts'), files);
    expect(problems.join('\n')).toContain('atual/diagrama.mmd, linha 6');
    expect(problems).toContain('atual/resumo.md: a caixa api cita src/outro.ts, que não está na cópia do repositório.');
    expect(problems).toContain('atual/resumo.md: a caixa fila não cita nenhum arquivo. Crie "## fila" com os arquivos em uma lista.');
  });

  it('cobra diagrama sem caixa', () => {
    expect(checkCurrentState('flowchart LR\n', '# x\n', files)).toContain('atual/diagrama.mmd não tem nenhuma caixa.');
  });
});

describe('provedores', () => {
  it('bloqueia o que não limita a leitura à cópia, com o motivo', () => {
    expect(codeBlockReason('claude')).toBeNull();
    expect(codeBlockReason('opencode')).toBeNull();
    expect(codeBlockReason('codex')).toContain('lê o disco inteiro');
  });
});

describe('sobra de nome oculto', () => {
  it('acha o nome grudado, que o marcador por palavra não pega', () => {
    expect(nameResidue('const anaSouzaId = 1', ['Ana Souza'])).toBe(true);
    expect(nameResidue('// PESSOA_OCULTA_1 revisou', ['Ana Souza'])).toBe(false);
    expect(nameResidue('const analytics = 1', ['Ana'])).toBe(false);
  });
});
