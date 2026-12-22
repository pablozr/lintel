import { parse } from 'yaml';
import { z } from 'zod';
import type { Architecture, ConstitutionRule } from '../../../../shared/contracts';
import type { Diagram } from '../../../../shared/diagram';
import type { Requirements } from './requirements';

/** A arquitetura como dados (ADR-0012): o agente escreve estes arquivos, o app confere e desenha. */
export const ARCHITECTURE_FILES = {
  diagram: 'arquitetura/diagrama.mmd',
  decisions: 'arquitetura/decisoes.yaml',
  document: 'arquitetura/arquitetura.md',
} as const;

const text = (what: string) => z.string(`falta ${what}`).trim().min(1, `falta ${what}`);
const ids = (what: string) => z.array(z.string(`${what}: cada item é um ID`).trim(), `falta a lista ${what}`);

const DECISIONS = z.object(
  {
    decisoes: z
      .array(
        z.object({
          id: text('id').regex(/^D-\d{2,}$/, 'o id precisa ser como D-01'),
          titulo: text('titulo'),
          decisao: text('decisao'),
          motivo: text('motivo'),
          requisitos: ids('requisitos').min(1, 'cite ao menos um requisito'),
          nos: ids('nos').min(1, 'cite ao menos um nó do diagrama'),
          alternativas: z
            .array(z.object({ opcao: text('opcao'), descartada_porque: text('descartada_porque') }), 'falta a lista alternativas')
            .min(1, 'cite ao menos uma alternativa descartada'),
          tradeoffs: z.array(text('o texto do trade-off'), 'falta a lista tradeoffs').min(1, 'cite ao menos um trade-off'),
          fontes: z
            .array(
              z.object({ titulo: text('titulo'), url: text('url').regex(/^https?:\/\/[^\s/]+\.[^\s]+$/, 'a url precisa começar com http:// ou https://') }),
              'falta a lista fontes',
            )
            .min(1, 'cite ao menos uma fonte'),
        }),
        'falta a lista decisoes',
      )
      .min(1, 'nenhuma decisão'),
    componentes: z.array(z.object({ no: text('no'), papel: text('papel'), requisitos: ids('requisitos') }), 'falta a lista componentes'),
    chokepoints: z.array(
      z.object({ no: text('no'), risco: text('risco'), mitigacao: text('mitigacao'), decisoes: ids('decisoes').default([]) }),
      'falta a lista chokepoints (use [] se não houver)',
    ),
    constituicao: z.array(z.object({ regra: text('regra'), como: text('como') })).default([]),
    constituicao_sugerida: z
      .array(z.object({ regra: text('regra'), proibe: z.array(z.string()).default([]), origem: text('origem') }))
      .default([]),
  },
  'o arquivo precisa ser um mapa com decisoes, componentes e chokepoints',
);

export function readArchitecture(source: string): { architecture: Architecture | null; errors: string[] } {
  let data: unknown;
  try {
    data = parse(source);
  } catch (error) {
    return { architecture: null, errors: [`O decisoes.yaml não é um YAML válido: ${(error as Error).message.split('\n')[0]}`] };
  }
  const result = DECISIONS.safeParse(data);
  if (!result.success) return { architecture: null, errors: result.error.issues.map((i) => `decisoes.yaml, ${where(data, i.path)}: ${i.message}.`) };
  const raw = result.data;
  return {
    errors: [],
    architecture: {
      decisions: raw.decisoes.map((d) => ({
        id: d.id,
        title: d.titulo,
        decision: d.decisao,
        reason: d.motivo,
        requirements: d.requisitos,
        nodes: d.nos,
        alternatives: d.alternativas.map((a) => ({ option: a.opcao, rejected: a.descartada_porque })),
        tradeoffs: d.tradeoffs,
        sources: d.fontes.map((f) => ({ title: f.titulo, url: f.url })),
      })),
      components: raw.componentes.map((c) => ({ node: c.no, role: c.papel, requirements: c.requisitos })),
      chokepoints: raw.chokepoints.map((c) => ({ node: c.no, risk: c.risco, mitigation: c.mitigacao, decisions: c.decisoes })),
      compliance: raw.constituicao.map((c) => ({ rule: c.regra, how: c.como })),
      suggestions: raw.constituicao_sugerida.map((s) => ({ text: s.regra, forbids: s.proibe, origin: s.origem })),
    },
  };
}

/** `decisoes[1] (D-02).fontes`: o caminho no yaml, com o ID quando o item tem um. */
function where(data: unknown, path: readonly PropertyKey[]): string {
  let value = data;
  let out = '';
  for (const key of path) {
    value = value && typeof value === 'object' ? (value as Record<PropertyKey, unknown>)[key] : undefined;
    if (typeof key === 'number') {
      const id = value && typeof value === 'object' ? (value as Record<string, unknown>)['id'] : undefined;
      out += `[${key}]${typeof id === 'string' ? ` (${id})` : ''}`;
    } else out += out ? `.${String(key)}` : String(key);
  }
  return out || 'arquivo';
}

/**
 * O que as três peças deixam a desejar juntas: IDs que não existem, nó sem explicação, requisito
 * que nada cobre, chokepoint de um lado só e decisão que fere a constituição.
 */
export function checkArchitecture(
  architecture: Architecture,
  diagram: Diagram,
  requirements: Requirements | null,
  rules: readonly ConstitutionRule[],
): string[] {
  const problems: string[] = [];
  const nodes = new Map(diagram.nodes.map((n) => [n.id, n]));
  const decisions = new Set<string>();
  for (const { id } of architecture.decisions) {
    if (decisions.has(id)) problems.push(`${id}: ID repetido.`);
    decisions.add(id);
  }

  const known = requirements ? requirementIds(requirements) : null;
  const covered = new Set<string>();
  const cite = (owner: string, list: readonly string[]) => {
    for (const id of list) {
      covered.add(id);
      if (known && !known.has(id)) problems.push(`${owner}: cita o requisito ${id}, que não existe.`);
    }
  };
  const knownNode = (owner: string, id: string) => {
    if (!nodes.has(id)) problems.push(`${owner}: cita o nó "${id}", que não está no diagrama.`);
  };

  for (const d of architecture.decisions) {
    cite(d.id, d.requirements);
    for (const id of d.nodes) knownNode(d.id, id);
  }
  for (const c of architecture.components) {
    knownNode('componentes', c.node);
    cite(`Componente "${c.node}"`, c.requirements);
  }
  const explained = new Set(architecture.components.map((c) => c.node));
  for (const id of nodes.keys()) if (!explained.has(id)) problems.push(`O nó "${id}" não está em componentes.`);

  const choked = new Set(architecture.chokepoints.map((c) => c.node));
  for (const c of architecture.chokepoints) {
    knownNode('chokepoints', c.node);
    if (nodes.get(c.node)?.chokepoint === false) problems.push(`O chokepoint "${c.node}" não está marcado no diagrama (class ${c.node} chokepoint).`);
    for (const id of c.decisions) if (!decisions.has(id)) problems.push(`Chokepoint "${c.node}": cita a decisão ${id}, que não existe.`);
  }
  for (const n of diagram.nodes)
    if (n.chokepoint && !choked.has(n.id)) problems.push(`O nó "${n.id}" é chokepoint no diagrama, mas não está em chokepoints.`);

  for (const id of known ?? []) if (!covered.has(id)) problems.push(`${id}: nenhuma decisão nem componente cobre este requisito.`);
  return [...problems, ...constitutionProblems(architecture, diagram, rules)];
}

function constitutionProblems(architecture: Architecture, diagram: Diagram, rules: readonly ConstitutionRule[]): string[] {
  const problems: string[] = [];
  const byId = new Set(rules.map((r) => r.id));
  for (const c of architecture.compliance)
    if (!byId.has(c.rule)) problems.push(`constituicao: cita a regra ${c.rule}, que não existe.`);
  for (const rule of rules) {
    if (!architecture.compliance.some((c) => c.rule === rule.id))
      problems.push(`${rule.id}: diga em constituicao como a arquitetura respeita esta regra ("${rule.text}").`);
    for (const term of rule.forbids) {
      for (const d of architecture.decisions)
        if (mentions(`${d.title}\n${d.decision}`, term))
          problems.push(`${d.id}: usa ${term}, que a regra ${rule.id} proíbe. Se for uma opção descartada, cite só em alternativas.`);
      for (const n of diagram.nodes)
        if (mentions(n.label, term)) problems.push(`O nó "${n.id}" usa ${term}, que a regra ${rule.id} proíbe.`);
    }
  }
  return problems;
}

/** O termo inteiro, sem diferenciar maiúscula nem acento: "Mongo" não acusa "Mongolia". */
function mentions(haystack: string, term: string): boolean {
  const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const escaped = plain(term).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, 'u').test(plain(haystack));
}

export function requirementIds(requirements: Requirements): Set<string> {
  return new Set(requirementTexts(requirements).map((r) => r.id));
}

export function requirementTexts(requirements: Requirements): { id: string; text: string }[] {
  return [...requirements.functional, ...requirements.nonFunctional, ...requirements.rules]
    .filter((r) => r.id)
    .map(({ id, text }) => ({ id, text }));
}
