import { describe, expect, it } from 'vitest';
import { parseUnifiedDiff, trimContext } from './diff';

const DIFF = [
  'diff --git a/requisitos/requisitos.md b/requisitos/requisitos.md',
  'index 111..222 100644',
  '--- a/requisitos/requisitos.md',
  '+++ b/requisitos/requisitos.md',
  '@@ -1,3 +1,3 @@',
  ' # Requisitos',
  '-RF-01 antigo',
  '+RF-01 novo',
  '--- linha que começa com traços',
  '@@ -40,2 +40,2 @@ contexto',
  ' fim',
  '\\ No newline at end of file',
  'diff --git a/requisitos/velho.md b/requisitos/velho.md',
  'deleted file mode 100644',
  '--- a/requisitos/velho.md',
  '+++ /dev/null',
  '@@ -1 +0,0 @@',
  '-tchau',
  '',
].join('\r\n');

describe('parseUnifiedDiff', () => {
  it('separa arquivos, linhas e saltos, com o caminho relativo à etapa', () => {
    const [changed, deleted] = parseUnifiedDiff(DIFF, 'requisitos');
    expect(changed?.path).toBe('requisitos.md');
    expect(changed?.change).toBe('mudou');
    expect(changed?.lines).toEqual([
      { kind: 'igual', text: '# Requisitos' },
      { kind: 'saiu', text: 'RF-01 antigo' },
      { kind: 'entrou', text: 'RF-01 novo' },
      { kind: 'saiu', text: '-- linha que começa com traços' },
      { kind: 'salto', text: '' },
      { kind: 'igual', text: 'fim' },
    ]);
    expect(deleted).toEqual({ path: 'velho.md', change: 'apagado', lines: [{ kind: 'saiu', text: 'tchau' }] });
  });

  it('guarda três linhas em volta de cada mudança e marca o que pulou, com a cerca aberta de cada lado', () => {
    const line = (kind: 'igual' | 'saiu' | 'entrou', text = 'a') => ({ kind, text });
    const same = Array.from({ length: 3 }, () => line('igual'));
    const gap = { kind: 'salto', text: '' };
    const trim = (lines: ReturnType<typeof line>[]) => trimContext([{ path: 'x.md', change: 'mudou', lines }])[0]!.lines;
    expect(trim([...same, line('igual'), line('entrou'), ...same, ...same, line('saiu'), ...same, ...same])).toEqual([
      gap, ...same, line('entrou'), ...same, ...same, line('saiu'), ...same,
    ]);
    expect(trim([line('saiu', '```'), ...same, line('igual'), ...same, line('entrou')])).toEqual([
      line('saiu', '```'), ...same, { ...gap, fences: { entrou: null, saiu: '```' } }, ...same, line('entrou'),
    ]);
  });

  it('diff vazio não tem arquivo', () => {
    expect(parseUnifiedDiff('', 'ata')).toEqual([]);
  });
});
