import type { ArchitectureView } from '../../../../shared/contracts';
import { parseDiagram } from '../../../../shared/diagram';
import { ARCHITECTURE_FILES, checkArchitecture, readArchitecture, requirementTexts } from '../domain/architecture';
import { CONSTITUTION_FILE, readConstitution } from '../domain/constitution';
import { POSITIONS_FILE, readPositions } from '../domain/positions';
import { readRequirements, REQUIREMENTS_FILES } from '../domain/requirements';
import type { ArtifactsDeps } from '../ports';

/** Lê a arquitetura do projeto e confere tudo. Sem nenhum arquivo ainda, não há problema a apontar. */
export async function loadArchitecture(deps: Pick<ArtifactsDeps, 'files'>, dir: string): Promise<ArchitectureView> {
  const [mmd, yaml, document, requisitos, constituicao, posicoes] = await Promise.all(
    [ARCHITECTURE_FILES.diagram, ARCHITECTURE_FILES.decisions, ARCHITECTURE_FILES.document, REQUIREMENTS_FILES.source, CONSTITUTION_FILE, POSITIONS_FILE].map(
      (path) => deps.files.read(dir, path),
    ),
  );
  const requirements = requisitos == null ? null : readRequirements(requisitos).requirements;
  const constitution = readConstitution(constituicao ?? null);
  const { positions, problem } = readPositions(posicoes ?? null);
  const view: ArchitectureView = {
    positions,
    positionsProblem: problem,
    agentActive: false,
    diagram: null,
    architecture: null,
    constitution,
    suggestions: [],
    problems: [],
    requirements: requirements ? requirementTexts(requirements) : [],
  };
  if (mmd == null && yaml == null && document == null) return view;

  if (mmd == null) view.problems.push('Falta o arquitetura/diagrama.mmd.');
  if (yaml == null) view.problems.push('Falta o arquitetura/decisoes.yaml.');
  if (!document?.trim()) view.problems.push('Falta o arquitetura/arquitetura.md.');
  const parsed = mmd == null ? null : parseDiagram(mmd);
  if (parsed) {
    view.diagram = parsed.diagram.nodes.length ? parsed.diagram : null;
    view.problems.push(...parsed.errors.map((e) => `diagrama.mmd${e.line ? `, linha ${e.line}` : ''}: ${e.message}`));
  }
  if (yaml != null) {
    const { architecture, errors } = readArchitecture(yaml);
    view.architecture = architecture;
    view.problems.push(...errors);
    const accepted = new Set(constitution.map((r) => r.text.toLowerCase()));
    view.suggestions = architecture?.suggestions.filter((s) => !accepted.has(s.text.toLowerCase())) ?? [];
  }
  // Com o diagrama quebrado, conferir os nós só repetiria o mesmo erro de outro jeito.
  if (view.architecture && parsed && !parsed.errors.length)
    view.problems.push(...checkArchitecture(view.architecture, parsed.diagram, requirements, constitution));
  return view;
}
