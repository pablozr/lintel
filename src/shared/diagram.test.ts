import { describe, expect, it } from 'vitest';
import { parseDiagram } from './diagram';

const OK = `%% pedidos
flowchart LR
  web["Painel web"]:::client
  subgraph nuvem["Nuvem"]
    api["API de pedidos"]:::service
    banco[PostgreSQL]:::db
  end
  web -->|"HTTPS"| api
  api -->|grava| banco
  class banco chokepoint
`;
const messages = (source: string) => parseDiagram(source).errors.map((e) => `${e.line}: ${e.message}`);

describe('parseDiagram', () => {
  it('lê nós, grupos, setas e chokepoints', () => {
    const { diagram, errors } = parseDiagram(OK.replace(/\n/g, '\r\n'));
    expect(errors).toEqual([]);
    expect(diagram).toEqual({
      direction: 'LR',
      groups: [{ id: 'nuvem', label: 'Nuvem' }],
      nodes: [
        { id: 'web', label: 'Painel web', kind: 'client', chokepoint: false, group: null },
        { id: 'api', label: 'API de pedidos', kind: 'service', chokepoint: false, group: 'nuvem' },
        { id: 'banco', label: 'PostgreSQL', kind: 'db', chokepoint: true, group: 'nuvem' },
      ],
      edges: [
        { from: 'web', to: 'api', label: 'HTTPS' },
        { from: 'api', to: 'banco', label: 'grava' },
      ],
    });
  });

  it('aceita a seta antes do nó e a classe chokepoint direto no nó', () => {
    const { diagram, errors } = parseDiagram('flowchart TD\na -->|"x"| b\na["A"]:::chokepoint\nb["B"]:::db');
    expect(errors).toEqual([]);
    expect(diagram.direction).toBe('TB');
    expect(diagram.nodes[0]).toMatchObject({ kind: 'service', chokepoint: true });
  });

  it.each([
    ['sequenceDiagram\na["A"]:::db', /1: O diagrama começa/],
    ['flowchart LR\na[("Banco")]:::db', /2: Escreva o nó como/],
    ['flowchart LR\na["A"]', /2: Escreva o nó como/],
    ['flowchart LR\na["A"]:::cache', /2: Classe "cache" desconhecida/],
    ['flowchart LR\na["A"]:::db\nb["B"]:::db\na --> b', /4: Escreva cada seta/],
    ['flowchart LR\na["A"]:::db\na -->|"x"| z', /3: A seta cita "z"/],
    ['flowchart LR\na["A"]:::db\nclassDef db fill:#fff', /3: "classDef" está fora/],
    ['flowchart LR\na["A"]:::db\na["B"]:::db', /3: O id "a" já foi usado/],
    ['flowchart LR\nsubgraph g["G"]\na["A"]:::db', /2: O subgraph não foi fechado/],
    ['flowchart LR\nsubgraph g["G"]\nend\na["A"]:::db', /null: O subgraph "g" está vazio/],
    ['flowchart LR\na["A"]:::db\nclass b chokepoint', /3: A classe chokepoint cita "b"/],
    ['', /não tem nenhum nó/],
  ])('recusa o que está fora do subconjunto: %s', (source, expected) => {
    expect(messages(source).join('\n')).toMatch(expected);
  });
});

describe('grupo dentro de grupo', () => {
  const NESTED = `flowchart LR
subgraph a["A"]
  subgraph b["B"]
    x["X"]:::service
  end
  y["Y"]:::service
end`;

  it('guarda o grupo de cima e o nó fica no de dentro', () => {
    const { diagram, errors } = parseDiagram(NESTED);
    expect(errors).toEqual([]);
    expect(diagram.groups).toEqual([{ id: 'a', label: 'A' }, { id: 'b', label: 'B', parent: 'a' }]);
    expect(diagram.nodes.map((n) => n.group)).toEqual(['b', 'a']);
  });

  it('um grupo só com subgrupos não é vazio; o subgrupo sem nó é', () => {
    expect(messages('flowchart LR\nsubgraph a["A"]\nsubgraph b["B"]\nx["X"]:::db\nend\nend')).toEqual([]);
    expect(messages('flowchart LR\nsubgraph a["A"]\nsubgraph b["B"]\nend\nx["X"]:::db\nend').join()).toMatch(/subgraph "b" está vazio/);
  });

  it('recusa um terceiro nível, com a linha, e segue lendo', () => {
    const { diagram, errors } = parseDiagram('flowchart LR\nsubgraph a["A"]\nsubgraph b["B"]\nsubgraph c["C"]\nx["X"]:::db\nend\nend\nend');
    expect(errors.map((e) => e.line)).toEqual([4]);
    expect(diagram.groups.map((g) => g.id)).toEqual(['a', 'b']);
    expect(diagram.nodes[0]!.group).toBe('b');
  });

  it('acusa o subgrupo que ficou sem "end"', () => {
    expect(messages('flowchart LR\nsubgraph a["A"]\nsubgraph b["B"]\nx["X"]:::db\nend').join()).toMatch(/2: O subgraph não foi fechado/);
  });
});
