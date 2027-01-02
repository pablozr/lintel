import { expect, it } from 'vitest';
import { type Block, parseMarkdown } from '../../../shared/markdown';
import { type PhasePart, readPhase } from './phase-reading';

const PHASE = `Estado: não iniciada  
Depende de: 1, 2  
ADRs: [0001](../adr/0001-fila.md), 0009

## Objetivo

O gerente aprova.

Segundo parágrafo do objetivo.

## Entra

Tasks. Marque \`[x]\` ao terminar cada uma. As de uma mesma onda podem andar em paralelo.

### Onda 1 (em paralelo)

- [ ] **T-01.** Criar a tabela \`pedidos\`.
- [x] **T-02.** Montar a tela.

### Onda 2

- [ ] **T-03.** Ligar as duas (mesmo offline). (depois de T-01, T-01, T-02)

## Fica fora

- Lote.

## Riscos combinados

| Risco | Quem |
| --- | --- |
| Senha | Helena |

## Pronto quando

- [ ] O pedido fica aprovado. **Verificar:** Abrir o \`painel\`.

## Requisitos

### RF-02

O gerente deve aprovar.

**Critérios de aceite**

- Um gesto basta.

## Notas para o agente

- Não use ORM.

_Gerado pelo Lintel de roadmap.yaml._
`;

const of = <K extends PhasePart['kind']>(parts: PhasePart[], kind: K) => parts.filter((p): p is Extract<PhasePart, { kind: K }> => p.kind === kind);
/** As posições do arquivo que a tela mostra, na ordem em que ele as tem. */
const covered = (parts: PhasePart[]) => parts.flatMap((p) => {
  if (p.kind === 'wave') return [p.at - 1, p.at];
  if (p.kind === 'goal') return [p.at - 1, p.at];
  if (p.kind === 'done') return [p.at];
  const from = p.kind === 'requirement' ? [p.at] : [];
  return [...from, ...p.blocks.map((_, i) => p.at + from.length + i)];
}).sort((a, b) => a - b);

const state = (text: string): Block[] => [{ kind: 'paragraph', inline: [{ kind: 'text', text }] }];

it('lê os fatos da fase, sem repetir dependência', () => {
  expect(readPhase(parseMarkdown(PHASE)).facts).toEqual({
    at: 0, state: state('não iniciada'), dependsOn: [1, 2], adrs: [{ number: '0001', href: '../adr/0001-fila.md' }, { number: '0009', href: '' }],
  });
  const free = readPhase(parseMarkdown('Estado: próxima  \nDepende de: nada  \nADRs: ')).facts;
  expect(free).toEqual({ at: 0, state: state('próxima'), dependsOn: [], adrs: [] });
});

it('o estado guarda o destino do link, e não leva junto a linha de baixo', () => {
  const read = (line: string) => readPhase(parseMarkdown(`${line}  \nDepende de: nada  \nADRs: `)).facts?.state;
  expect(read('Estado: pronta, no [quadro](https://example.com/q), desde `maio`')).toEqual([{ kind: 'paragraph', inline: [
    { kind: 'text', text: 'pronta, no ' }, { kind: 'link', text: 'quadro', href: 'https://example.com/q' }, { kind: 'text', text: ', desde ' }, { kind: 'code', text: 'maio' },
  ] }]);
  expect(read('**Estado:** [aceita](fase-2.md)')).toEqual([{ kind: 'paragraph', inline: [{ kind: 'link', text: 'aceita', href: 'fase-2.md' }] }]);
});

it('lê as ondas com o código, o que cada tarefa espera e o que já está marcado no arquivo', () => {
  const waves = of(readPhase(parseMarkdown(PHASE)).parts, 'wave');
  expect(waves.map((w) => [w.number, w.parallel, w.tasks.map((t) => [t.id, t.after, t.checked])])).toEqual([
    [1, true, [['T-01', [], false], ['T-02', [], true]]],
    [2, false, [['T-03', ['T-01', 'T-02'], false]]],
  ]);
  expect(waves[1]!.tasks[0]!.text).toEqual(parseMarkdown('Ligar as duas (mesmo offline).').map((b) => b.kind === 'paragraph' ? { ...b, inline: [{ kind: 'text', text: ' Ligar as duas (mesmo offline).' }] } : b));
});

it('nenhum bloco do arquivo some, e a posição de cada um é a do arquivo', () => {
  const blocks = parseMarkdown(PHASE);
  const { parts } = readPhase(blocks);
  expect(covered(parts)).toEqual(blocks.slice(1).map((_, i) => i + 1));
  for (const part of of(parts, 'markdown')) expect(part.blocks).toEqual(blocks.slice(part.at, part.at + part.blocks.length));
  const kept = JSON.stringify(of(parts, 'markdown'));
  for (const text of ['Segundo parágrafo', 'Riscos combinados', 'Helena', 'Não use ORM']) expect(kept).toContain(text);
  expect(of(parts, 'foot')).toHaveLength(2);
  expect(of(parts, 'requirement')[0]).toMatchObject({ id: 'RF-02', blocks: [{ kind: 'paragraph' }, { kind: 'paragraph' }, { kind: 'list' }] });
});

it('onda ou critério fora do formato fica como markdown, e o resto da fase continua lido', () => {
  const blocks = parseMarkdown(PHASE.replace('**T-02.** Montar a tela.', 'Montar a tela, sem código.').replace('**Verificar:** Abrir', 'Abrir'));
  const { parts } = readPhase(blocks);
  expect(of(parts, 'wave').map((w) => w.number)).toEqual([2]);
  expect(of(parts, 'done')).toEqual([]);
  expect(JSON.stringify(of(parts, 'markdown'))).toContain('Onda 1 (em paralelo)');
  expect(covered(parts)).toEqual(blocks.slice(1).map((_, i) => i + 1));
});

it.each(['', 'Um texto qualquer.\n\n## Objetivo\n\nOutro.', 'Estado: próxima  \nDepende de: a primeira  \nADRs: ', '## Entra\n\n### Onda 1\n\n- [ ] **T-01.** A'])('documento que não é uma fase é todo markdown: %j', (source) => {
  const blocks: Block[] = parseMarkdown(source);
  expect(readPhase(blocks)).toEqual({ facts: null, parts: blocks.length ? [{ kind: 'markdown', at: 0, blocks }] : [] });
});
