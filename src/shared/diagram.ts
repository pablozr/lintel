/**
 * O diagrama da arquitetura como dados (ADR-0012): lê o subconjunto de Mermaid que o arquiteto
 * escreve em `arquitetura/diagrama.mmd`. O que está fora do subconjunto é erro, com a linha.
 *
 *   flowchart LR
 *     web["Painel web"]:::client
 *     subgraph nuvem["Nuvem"]
 *       api["API"]:::service
 *     end
 *
 * Um subgraph pode conter outros, num nível só (ADR-0048).
 *     web -->|"HTTPS"| api
 *     class api chokepoint
 */

export const NODE_KINDS = ['client', 'service', 'db', 'queue', 'external'] as const;
export type NodeKind = (typeof NODE_KINDS)[number];

export interface DiagramNode {
  id: string;
  label: string;
  kind: NodeKind;
  /** Ponto de gargalo ou de falha única: marcado com a classe `chokepoint`. */
  chokepoint: boolean;
  /** O grupo (subgraph) em que o nó está, ou null. */
  group: string | null;
}

export interface DiagramGroup {
  id: string;
  label: string;
  /** O grupo de fora, só quando este está dentro de outro (ADR-0048). */
  parent?: string;
}

export interface DiagramEdge {
  from: string;
  to: string;
  label: string;
}

export interface Diagram {
  direction: 'LR' | 'TB';
  groups: DiagramGroup[];
  nodes: DiagramNode[];
  edges: DiagramEdge[];
}

export interface DiagramError {
  /** A linha do arquivo, a partir de 1, ou null quando o erro é do diagrama todo. */
  line: number | null;
  message: string;
}

const ID = '[A-Za-z][A-Za-z0-9_]*';
const TEXT = '(?:"([^"]*)"|([^"\\[\\]|]+))';
const HEADER = /^flowchart\s+(LR|TB|TD)$/;
const SUBGRAPH = new RegExp(`^subgraph\\s+(${ID})\\s*\\[${TEXT}\\]$`);
const NODE = new RegExp(`^(${ID})\\s*\\[${TEXT}\\]\\s*:::\\s*([A-Za-z]+)$`);
const EDGE = new RegExp(`^(${ID})\\s*-->\\s*\\|${TEXT}\\|\\s*(${ID})$`);
const CLASS = new RegExp(`^class\\s+(${ID}(?:\\s*,\\s*${ID})*)\\s+chokepoint$`);

export function parseDiagram(source: string): { diagram: Diagram; errors: DiagramError[] } {
  const diagram: Diagram = { direction: 'LR', groups: [], nodes: [], edges: [] };
  const errors: DiagramError[] = [];
  const edges: (DiagramEdge & { line: number })[] = [];
  const marks: { id: string; line: number }[] = [];
  const ids = new Set<string>();
  let header = false;
  /** Os subgraphs abertos, o de fora primeiro. */
  const open: { id: string; line: number }[] = [];

  const declare = (id: string, line: number): boolean => {
    if (ids.has(id)) {
      errors.push({ line, message: `O id "${id}" já foi usado.` });
      return false;
    }
    ids.add(id);
    return true;
  };

  source.split(/\r\n|\r|\n/).forEach((raw, index) => {
    const line = index + 1;
    const text = raw.trim().replace(/;$/, '').trim();
    if (!text || text.startsWith('%%')) return;
    if (!header) {
      const match = HEADER.exec(text);
      if (!match) errors.push({ line, message: 'O diagrama começa com "flowchart LR" ou "flowchart TB".' });
      else diagram.direction = match[1] === 'LR' ? 'LR' : 'TB';
      header = true;
      if (match) return;
    }

    const subgraph = SUBGRAPH.exec(text);
    if (subgraph) {
      const id = subgraph[1]!;
      if (open.length >= 2) {
        errors.push({ line, message: 'Os grupos vão até dois níveis: um subgraph dentro de outro, e não mais.' });
        // O "end" dele ainda precisa fechar alguma coisa; os nós ficam no grupo de dentro.
        open.push({ id: open[1]!.id, line });
        return;
      }
      const parent = open[0]?.id;
      if (declare(id, line)) diagram.groups.push({ id, label: label(subgraph[2], subgraph[3]), ...(parent === undefined ? {} : { parent }) });
      open.push({ id, line });
      return;
    }
    if (text === 'end') {
      if (!open.pop()) errors.push({ line, message: '"end" sem um subgraph aberto.' });
      return;
    }
    const node = NODE.exec(text);
    if (node) {
      const id = node[1]!;
      const kind = node[4]!;
      const isKind = (NODE_KINDS as readonly string[]).includes(kind);
      if (!isKind && kind !== 'chokepoint')
        errors.push({ line, message: `Classe "${kind}" desconhecida. Use ${NODE_KINDS.join(', ')} ou chokepoint.` });
      const name = label(node[2], node[3]);
      if (!name) errors.push({ line, message: `O nó "${id}" está sem texto.` });
      if (declare(id, line))
        diagram.nodes.push({
          id,
          label: name,
          kind: isKind ? (kind as NodeKind) : 'service',
          chokepoint: kind === 'chokepoint',
          group: open.at(-1)?.id ?? null,
        });
      return;
    }
    const edge = EDGE.exec(text);
    if (edge) {
      const name = label(edge[2], edge[3]);
      if (!name) errors.push({ line, message: 'A seta está sem rótulo.' });
      edges.push({ from: edge[1]!, to: edge[4]!, label: name, line });
      return;
    }
    const marked = CLASS.exec(text);
    if (marked) {
      for (const id of marked[1]!.split(',')) marks.push({ id: id.trim(), line });
      return;
    }
    errors.push({ line, message: explain(text) });
  });

  for (const { line } of open) errors.push({ line, message: 'O subgraph não foi fechado com "end".' });
  const nodes = new Map(diagram.nodes.map((n) => [n.id, n]));
  for (const { line, ...edge } of edges) {
    const missing = [edge.from, edge.to].filter((id) => !nodes.has(id));
    for (const id of missing) errors.push({ line, message: `A seta cita "${id}", que não é um nó declarado.` });
    if (edge.from === edge.to) errors.push({ line, message: `A seta sai de "${edge.from}" e volta para ele mesmo.` });
    else if (!missing.length) diagram.edges.push(edge);
  }
  for (const { id, line } of marks) {
    const node = nodes.get(id);
    if (node) node.chokepoint = true;
    else errors.push({ line, message: `A classe chokepoint cita "${id}", que não é um nó declarado.` });
  }
  const filled = new Set(diagram.nodes.map((n) => n.group));
  for (const g of diagram.groups) if (g.parent !== undefined && filled.has(g.id)) filled.add(g.parent);
  for (const g of diagram.groups) if (!filled.has(g.id)) errors.push({ line: null, message: `O subgraph "${g.id}" está vazio.` });
  if (!diagram.nodes.length) errors.push({ line: null, message: 'O diagrama não tem nenhum nó.' });
  errors.sort((a, b) => (a.line ?? Infinity) - (b.line ?? Infinity));
  return { diagram, errors };
}

/** Diz o que escrever no lugar dos desvios mais comuns de quem conhece o Mermaid inteiro. */
function explain(text: string): string {
  if (/^(classDef|style|linkStyle|click|direction)\b/.test(text))
    return `"${text.split(/\s/)[0]}" está fora do subconjunto: as cores e a disposição são do app.`;
  if (/^subgraph\b/.test(text)) return 'Escreva o grupo como subgraph id["Nome"].';
  if (/^class\s/.test(text)) return 'A linha class só aceita "class id1,id2 chokepoint".';
  if (/--|==|-\.|~~~/.test(text)) return 'Escreva cada seta numa linha, com nós já declarados: a -->|"rótulo"| b.';
  if (new RegExp(`^${ID}\\s*[\\[({>]`).test(text)) return 'Escreva o nó como id["Texto"]:::service (só colchetes simples, com a classe).';
  return `Sintaxe fora do subconjunto: "${text.slice(0, 60)}".`;
}

function label(quoted: string | undefined, plain: string | undefined): string {
  return (quoted ?? plain ?? '')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
