import type { Architecture, ConstitutionRule, ProjectAdr, RoadmapView } from '../../../../shared/contracts';
import { ADR_FILES, adrIndexMarkdown, adrMarkdown, adrPaths, checkAdrs, GENERATED, prepareAdrTraces, readAdrs, requirementItems, type AdrSet } from '../domain/adrs';
import { ARCHITECTURE_FILES, readArchitecture } from '../domain/architecture';
import { CONSTITUTION_FILE, readConstitution } from '../domain/constitution';
import { readRequirements, REQUIREMENTS_FILES, type RequirementItem } from '../domain/requirements';
import {
  agentsMarkdown,
  checkRoadmap,
  phaseMarkdown,
  phaseViews,
  readRoadmap,
  ROADMAP_FILES,
  roadmapIndexMarkdown,
  suggestMode,
  type Roadmap,
} from '../domain/roadmap';
import type { ArtifactsDeps } from '../ports';

/** Tudo o que a etapa de roadmap lê, com os problemas separados por quem os conserta. */
export interface RoadmapInspection {
  adrs: AdrSet | null;
  roadmap: Roadmap | null;
  /** O `roadmap.yaml` existe, mesmo com erro. */
  hasRoadmap: boolean;
  /** Problemas do `adrs.yaml`: são da skill `adr`. */
  adrProblems: string[];
  /** Problemas do `roadmap.yaml`: são da skill `roadmap`. */
  roadmapProblems: string[];
  warnings: string[];
  /** O `AGENTS.md` que está no projeto e que o app não escreveu; null se não há um assim. */
  ownAgents: string | null;
  architecture: Architecture | null;
  constitution: ConstitutionRule[];
  items: ReadonlyMap<string, RequirementItem>;
  traces: ProjectAdr[];
}

/** As fases, as ADRs e o que a checagem acha delas (ADR-0016). */
export async function loadRoadmap(deps: Pick<ArtifactsDeps, 'files'>, dir: string): Promise<RoadmapView> {
  const found = await inspectRoadmap(deps, dir);
  const { adrs, roadmap, architecture, items } = found;
  return {
    mode: adrs?.mode ?? roadmap?.mode ?? null,
    suggestion:
      architecture && items.size
        ? { mode: suggestMode(items.size, architecture.decisions.length), requirements: items.size, decisions: architecture.decisions.length }
        : null,
    summary: roadmap?.summary ?? '',
    adrs: found.traces,
    phases: roadmap ? phaseViews(roadmap) : [],
    problems: [...found.adrProblems, ...found.roadmapProblems],
    warnings: found.warnings,
  };
}

export async function inspectRoadmap({ files }: Pick<ArtifactsDeps, 'files'>, dir: string): Promise<RoadmapInspection> {
  const [adrsYaml, roadmapYaml, decisoes, requisitos, constituicao, agents] = await Promise.all([
    files.read(dir, ADR_FILES.source),
    files.read(dir, ROADMAP_FILES.source),
    files.read(dir, ARCHITECTURE_FILES.decisions),
    files.read(dir, REQUIREMENTS_FILES.source),
    files.read(dir, CONSTITUTION_FILE),
    files.read(dir, ROADMAP_FILES.agents),
  ]);
  const architecture = decisoes === null ? null : readArchitecture(decisoes).architecture;
  const requirements = requisitos === null ? null : readRequirements(requisitos).requirements;
  const items = requirementItems(requirements);
  const adrs = adrsYaml === null ? null : readAdrs(adrsYaml);
  const roadmap = roadmapYaml === null ? null : readRoadmap(roadmapYaml);
  const prepared = prepareAdrTraces(adrs?.set?.adrs ?? [], architecture, items);
  const meetings = await files.meetingSegments(dir, prepared.names);
  const traces = prepared.withQuotes(meetings);
  const found: RoadmapInspection = {
    adrs: adrs?.set ?? null,
    roadmap: roadmap?.roadmap ?? null,
    hasRoadmap: roadmap !== null,
    adrProblems: adrs?.errors ?? [],
    roadmapProblems: roadmap?.errors ?? [],
    warnings: [],
    ownAgents: agents?.trim() && !agents.includes(GENERATED) ? agents : null,
    architecture,
    constitution: readConstitution(constituicao),
    items,
    traces,
  };
  if (!adrs && !roadmap) return found;

  // Sem a fonte não há o que conferir, e o agente desta etapa não conserta a de outra: vira aviso.
  if (!architecture) found.warnings.push('Sem um arquitetura/decisoes.yaml válido, as ADRs não foram conferidas com as decisões.');
  if (!requirements) found.warnings.push('Sem um requisitos/requisitos.yaml válido, as fases não foram conferidas com os requisitos.');
  if (found.ownAgents) found.warnings.push('O AGENTS.md do projeto não foi escrito pelo Lintel e ficou como estava.');

  if (found.adrs) {
    found.adrProblems.push(...checkAdrs(found.adrs, architecture));
    if (architecture && requirements)
      for (const adr of traces)
        if (adr.state !== 'substituida' && !adr.origins.some((o) => o.speech))
          found.warnings.push(`ADR ${adr.number}: nenhuma fala de reunião a sustenta; os requisitos dela são inferidos.`);
  } else if (!adrs) found.adrProblems.push('Falta o adr/adrs.yaml.');
  if (found.roadmap) found.roadmapProblems.push(...checkRoadmap(found.roadmap, found.adrs, requirements ? new Set(items.keys()) : null));
  return found;
}

/** Os `.md` que saem dos dois yamls, por caminho a partir da raiz do projeto. */
export function roadmapDocuments({ adrs, roadmap, constitution, items, traces }: RoadmapInspection): Map<string, string> {
  const out = new Map<string, string>();
  const paths = adrPaths(adrs?.adrs ?? []);
  if (adrs) {
    out.set(ADR_FILES.index, adrIndexMarkdown(adrs.adrs));
    traces.forEach((trace, i) => out.set(trace.path, adrMarkdown(adrs.adrs[i]!, trace, paths)));
  }
  if (roadmap) {
    out.set(ROADMAP_FILES.index, roadmapIndexMarkdown(roadmap));
    phaseViews(roadmap).forEach((phase, i) => out.set(phase.path, phaseMarkdown(phase, i === 0, items, paths)));
    out.set(ROADMAP_FILES.agents, agentsMarkdown(roadmap, constitution));
  }
  return out;
}
