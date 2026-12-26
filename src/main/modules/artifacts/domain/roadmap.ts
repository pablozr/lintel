import { z } from 'zod';
import type { ConstitutionRule, RoadmapMode, RoadmapPhase, RoadmapTask } from '../../../../shared/contracts';
import { ADR_FILES, adrNumber, fileName, GENERATED, modeField, oneLine, type Adr } from './adrs';
import type { RequirementItem } from './requirements';
import { fileSlug } from './slug';
import { ids, readYaml, text } from './yaml-source';

/** O roadmap como dados: o agente escreve o yaml; os `.md` das fases e o AGENTS.md saem daqui. */
export const ROADMAP_FOLDER = 'roadmap';
export const ROADMAP_FILES = { source: 'roadmap/roadmap.yaml', index: 'roadmap/README.md', agents: 'AGENTS.md' } as const;

/** Até este tamanho, uma fase só dá conta (modo rápido). */
const QUICK = { requirements: 8, decisions: 4 };

export interface Roadmap {
  project: string;
  mode: RoadmapMode;
  summary: string;
  rules: string[];
  phases: Omit<RoadmapPhase, 'waves' | 'path'>[] & { tasks: RoadmapTask[] }[];
}

type Phase = Roadmap['phases'][number];

const lines = (what: string) => z.array(text(`o texto em ${what}`), `falta a lista ${what}`);
const phaseNumber = z.number('o número da fase precisa ser um inteiro').int('o número da fase precisa ser um inteiro').min(1, 'as fases começam em 1');

const ROADMAP = z.object(
  {
    projeto: text('projeto'),
    modo: modeField,
    resumo: text('resumo'),
    regras: lines('regras').default([]),
    fases: z
      .array(
        z.object({
          numero: phaseNumber,
          nome: text('nome'),
          depende_de: z.array(phaseNumber, 'falta a lista depende_de (use [] se não houver)'),
          adrs: z.array(adrNumber('adrs'), 'falta a lista adrs').min(1, 'cite ao menos uma ADR'),
          requisitos: ids('requisitos').min(1, 'cite ao menos um requisito'),
          objetivo: text('objetivo'),
          entra: z
            .array(z.object({ id: text('id').regex(/^T-\d{2,}$/, 'o id precisa ser como T-01'), tarefa: text('tarefa'), depende_de: ids('depende_de').default([]) }), 'falta a lista entra')
            .min(1, 'a fase não tem tarefa'),
          fica_fora: lines('fica_fora').min(1, 'diga ao menos uma coisa que fica fora'),
          entregaveis: lines('entregaveis').min(1, 'cite ao menos um entregável'),
          pronto_quando: z
            .array(z.object({ criterio: text('criterio'), verificar: text('verificar (o comando, o teste ou o que ver rodando)') }), 'falta a lista pronto_quando')
            .min(1, 'cite ao menos um critério de pronto'),
          notas: lines('notas').default([]),
        }),
        'falta a lista fases',
      )
      .min(1, 'nenhuma fase'),
  },
  'o arquivo precisa ser um mapa com projeto, modo, resumo e fases',
);

export function readRoadmap(source: string): { roadmap: Roadmap | null; errors: string[] } {
  const { data, errors } = readYaml('roadmap.yaml', source, ROADMAP);
  if (!data) return { roadmap: null, errors };
  return {
    errors: [],
    roadmap: {
      project: oneLine(data.projeto),
      mode: data.modo,
      summary: data.resumo,
      rules: data.regras,
      phases: data.fases.map((f) => ({
        number: f.numero,
        name: oneLine(f.nome),
        dependsOn: f.depende_de,
        adrs: f.adrs,
        requirements: f.requisitos,
        goal: f.objetivo,
        tasks: f.entra.map((t) => ({ id: t.id, task: t.tarefa, dependsOn: t.depende_de })),
        outside: f.fica_fora,
        deliverables: f.entregaveis,
        done: f.pronto_quando.map((d) => ({ criterion: d.criterio, check: d.verificar })),
        notes: f.notas,
      })),
    },
  };
}

/** O modo que o tamanho do projeto pede; a pessoa escolhe. */
export function suggestMode(requirements: number, decisions: number): RoadmapMode {
  return requirements <= QUICK.requirements && decisions <= QUICK.decisions ? 'rapido' : 'completo';
}

/**
 * As tarefas em ondas: cada uma entra na primeira onda em que tudo de que ela depende já ficou para
 * trás. O que está num ciclo vem em `stuck`.
 */
export function taskWaves(tasks: readonly RoadmapTask[]): { waves: RoadmapTask[][]; stuck: RoadmapTask[] } {
  const nodes = tasks.map((task) => ({ task, pending: 0, wave: 0 }));
  const dependents = new Map<string, typeof nodes>();
  for (const task of tasks) dependents.set(task.id, []);
  for (const node of nodes) {
    for (const id of node.task.dependsOn) {
      const waiting = dependents.get(id);
      if (!waiting) continue; // A validação aponta IDs desconhecidos à parte dos ciclos.
      waiting.push(node);
      node.pending++;
    }
  }

  // A fila cresce em ordem de onda. Só a última dependência libera a tarefa.
  const ready = nodes.filter((node) => node.pending === 0);
  for (const { task, wave } of ready) {
    const waiting = dependents.get(task.id);
    if (!waiting) continue;
    dependents.delete(task.id); // Um ID repetido libera seus dependentes uma única vez.
    for (const node of waiting) {
      node.pending--;
      if (node.pending === 0) {
        node.wave = wave + 1;
        ready.push(node);
      }
    }
  }

  // A ordem do YAML dentro de cada onda independe da ordem de liberação.
  const waves: RoadmapTask[][] = [];
  const stuck: RoadmapTask[] = [];
  for (const { task, pending, wave } of nodes) {
    if (pending) stuck.push(task);
    else (waves[wave] ??= []).push(task);
  }
  return { waves, stuck };
}

/** O roadmap contra as ADRs e os requisitos, nos dois sentidos (ADR-0016). */
export function checkRoadmap(roadmap: Roadmap, adrs: { mode: RoadmapMode; adrs: readonly Adr[] } | null, requirements: ReadonlySet<string> | null): string[] {
  const problems: string[] = [];
  const phases = new Set(roadmap.phases.map((p) => p.number));
  const seen = new Set<number>();
  const taskPhase = new Map<string, number>();
  const usedAdrs = new Set<string>();
  const delivered = new Set<string>();
  const byNumber = adrs && new Map(adrs.adrs.map((a) => [a.number, a]));
  if (adrs && adrs.mode !== roadmap.mode) problems.push(`roadmap.yaml está no modo ${roadmap.mode}, mas adrs.yaml está no modo ${adrs.mode}.`);
  if (roadmap.mode === 'rapido' && roadmap.phases.length > 1) problems.push('No modo rápido, o roadmap tem uma fase só.');

  for (const phase of roadmap.phases) {
    const add = (message: string) => problems.push(`Fase ${phase.number}: ${message}`);
    if (seen.has(phase.number)) add('número repetido.');
    seen.add(phase.number);
    for (const n of phase.dependsOn) {
      if (!phases.has(n)) add(`depende da fase ${n}, que não existe.`);
      else if (n >= phase.number) add(`só pode depender de uma fase de número menor, e cita a ${n}.`);
    }
    for (const n of phase.adrs) {
      usedAdrs.add(n);
      const adr = byNumber?.get(n);
      if (byNumber && !adr) add(`cita a ADR ${n}, que não existe.`);
      else if (adr?.state === 'substituida') add(`cita a ADR ${n}, que foi substituída${adr.replacedBy ? ` pela ${adr.replacedBy}` : ''}.`);
    }
    for (const id of phase.requirements) {
      delivered.add(id);
      if (requirements && !requirements.has(id)) add(`cita o requisito ${id}, que não existe.`);
    }
    problems.push(...taskProblems(phase, taskPhase));
  }
  for (const adr of adrs?.adrs ?? [])
    if (adr.state !== 'substituida' && !usedAdrs.has(adr.number)) problems.push(`ADR ${adr.number}: nenhuma fase cita esta ADR.`);
  for (const id of requirements ?? []) if (!delivered.has(id)) problems.push(`${id}: nenhuma fase entrega este requisito.`);
  return problems;
}

function taskProblems(phase: Phase, taskPhase: Map<string, number>): string[] {
  const problems: string[] = [];
  const own = new Set(phase.tasks.map((t) => t.id));
  for (const task of phase.tasks) {
    const add = (message: string) => problems.push(`Fase ${phase.number}, ${task.id}: ${message}`);
    if (taskPhase.has(task.id)) add('ID repetido; a numeração das tarefas segue de uma fase para a outra.');
    taskPhase.set(task.id, phase.number);
    for (const id of task.dependsOn)
      if (!own.has(id)) add(`depende de ${id}, que não é uma tarefa desta fase. Dependência entre fases vai no depende_de da fase.`);
  }
  const { stuck } = taskWaves(phase.tasks);
  if (stuck.length) problems.push(`Fase ${phase.number}: dependência em círculo entre ${stuck.map((t) => t.id).join(', ')}.`);
  return problems;
}

export function phasePath(phase: Pick<Phase, 'number' | 'name'>): string {
  return `${ROADMAP_FOLDER}/fase-${phase.number}-${fileSlug(phase.name) || 'fase'}.md`;
}

/** As fases na ordem do número, com as tarefas em ondas. */
export function phaseViews(roadmap: Roadmap): RoadmapPhase[] {
  return sorted(roadmap).map(({ tasks, ...phase }) => {
    const { waves, stuck } = taskWaves(tasks);
    return { ...phase, path: phasePath(phase), waves: stuck.length ? [...waves, stuck] : waves };
  });
}

function sorted(roadmap: Roadmap): Phase[] {
  return [...roadmap.phases].sort((a, b) => a.number - b.number);
}

/** Uma fase em Markdown, no modelo de `docs/roadmap/README.md` deste repositório. */
export function phaseMarkdown(phase: RoadmapPhase, first: boolean, items: ReadonlyMap<string, RequirementItem>, adrPaths: ReadonlyMap<string, string>): string {
  const adrs = phase.adrs.map((n) => {
    const path = adrPaths.get(n);
    return path ? `[${n}](../${path})` : n;
  });
  const out = [
    `# Fase ${phase.number}: ${phase.name}`,
    '',
    `Estado: ${first ? 'próxima' : 'não iniciada'}  `,
    `Depende de: ${phase.dependsOn.length ? phase.dependsOn.join(', ') : 'nada'}  `,
    `ADRs: ${adrs.join(', ')}`,
    '',
    '## Objetivo',
    '',
    phase.goal,
    '',
    '## Entra',
    '',
    'Tasks. Marque `[x]` ao terminar cada uma. As de uma mesma onda podem andar em paralelo.',
    '',
  ];
  phase.waves.forEach((wave, i) => {
    out.push(`### Onda ${i + 1}${wave.length > 1 ? ' (em paralelo)' : ''}`, '');
    for (const t of wave) out.push(`- [ ] **${t.id}.** ${oneLine(t.task)}${t.dependsOn.length ? ` (depois de ${t.dependsOn.join(', ')})` : ''}`);
    out.push('');
  });
  out.push('## Fica fora', '', ...bullets(phase.outside), '', '## Entregáveis', '', ...bullets(phase.deliverables), '', '## Pronto quando', '');
  for (const d of phase.done) out.push(`- [ ] ${oneLine(d.criterion)} **Verificar:** ${oneLine(d.check)}`);
  out.push('', '## Requisitos', '');
  for (const id of phase.requirements) {
    const item = items.get(id);
    out.push(`### ${id}`, '', item?.text ? oneLine(item.text) : '_Requisito não encontrado._', '');
    if (item?.criteria.length) out.push('**Critérios de aceite**', '', ...bullets(item.criteria), '');
  }
  if (phase.notes.length) out.push('## Notas para o agente', '', ...bullets(phase.notes), '');
  out.push(`${GENERATED} de roadmap.yaml._`, '');
  return out.join('\n');
}

export function roadmapIndexMarkdown(roadmap: Roadmap): string {
  const phases = phaseViews(roadmap);
  return [
    `# Roadmap de ${roadmap.project}`,
    '',
    roadmap.summary,
    '',
    '## Fases',
    '',
    ...phases.map((p, i) => {
      const after = p.dependsOn.length ? `depois da ${p.dependsOn.join(', da ').replace(/, da (\d+)$/, ' e da $1')}` : 'não depende de outra fase';
      return `- [Fase ${p.number}: ${p.name}](${fileName(p.path)}). ${oneLine(p.goal)} (${after}; ${i === 0 ? '**próxima**' : 'não iniciada'})`;
    }),
    '',
    '## Como acompanhar',
    '',
    '- Estados: não iniciada, próxima, em andamento e pronta.',
    '- Comece pela fase marcada como **próxima** e mude o estado dela para "em andamento", aqui e no arquivo da fase.',
    '- Marque cada task de "Entra" ao terminar, e cada critério de "Pronto quando" só com a evidência ao lado.',
    '- Com tudo marcado, a fase fica "pronta" e a seguinte vira a **próxima**.',
    '- O que está em "Fica fora" não é para fazer, mesmo que pareça fácil.',
    '',
    `${GENERATED} de roadmap.yaml._`,
    '',
  ].join('\n');
}

/** O `AGENTS.md` do projeto: por onde um agente de código começa e o que ele não pode contrariar. */
export function agentsMarkdown(roadmap: Roadmap, constitution: readonly ConstitutionRule[]): string {
  const rules = [...constitution.map((r) => `**${r.id}.** ${oneLine(r.text)}${r.forbids.length ? ` (proíbe: ${r.forbids.join(', ')})` : ''}`), ...roadmap.rules.map(oneLine)];
  return [
    `# ${roadmap.project}`,
    '',
    roadmap.summary,
    '',
    '## Antes de mexer em qualquer coisa',
    '',
    `1. Leia \`${ROADMAP_FILES.index}\` e ache a fase **em andamento** ou, se nenhuma estiver, a **próxima**.`,
    '2. Leia o arquivo dessa fase. Trabalhe só no que está em "Entra". O que está em "Fica fora" não é para fazer, mesmo que pareça fácil.',
    '3. Leia as ADRs que a fase cita. Uma ADR aceita é lei: se precisar contrariar uma, pare e pergunte.',
    '4. Ao terminar uma task de "Entra", marque `[x]` no arquivo da fase.',
    '5. A fase só termina quando todos os itens de "Pronto quando" passam. Marque cada um com a evidência (comando e resultado) e mude o estado da fase no arquivo dela e no roadmap.',
    '',
    '## Regras',
    '',
    ...(rules.length ? bullets(rules) : ['Nenhuma além das ADRs.']),
    '',
    '## Documentos',
    '',
    `- Roadmap: \`${ROADMAP_FOLDER}/\``,
    `- Decisões: \`${ADR_FILES.index}\``,
    '- Requisitos: `requisitos.pdf`. Cada fase repete os que ela entrega, com os critérios de aceite.',
    '- Diagrama da arquitetura: `arquitetura.png`.',
    '',
    `${GENERATED} de roadmap.yaml._`,
    '',
  ].join('\n');
}

function bullets(items: readonly string[]): string[] {
  return items.map((item) => `- ${oneLine(item)}`);
}
