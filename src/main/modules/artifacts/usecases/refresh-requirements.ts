import {
  checkRequirements,
  countReviewFindings,
  readRequirements,
  REQUIREMENTS_FILES,
  requirementsMarkdown,
  SECTIONS,
} from '../domain/requirements';
import type { ArtifactsDeps } from '../ports';

export interface RequirementsRefresh {
  /** Os arquivos gerados que mudaram. */
  written: string[];
  /** O que a checagem achou, como `RF-01: Sem critério de aceite.` */
  problems: string[];
  /** Os problemas listados em `revisao.md`, ou null sem revisão. */
  reviewFindings: number | null;
}

/**
 * Depois de uma execução na etapa de requisitos: gera o `requisitos.md` do yaml (só reescreve se
 * mudou), roda a checagem da ADR-0016 e conta o que a revisão apontou.
 */
export async function refreshRequirements(deps: Pick<ArtifactsDeps, 'files'>, dir: string): Promise<RequirementsRefresh> {
  const review = await deps.files.read(dir, REQUIREMENTS_FILES.review);
  const result: RequirementsRefresh = { written: [], problems: [], reviewFindings: review === null ? null : countReviewFindings(review) };
  const source = await deps.files.read(dir, REQUIREMENTS_FILES.source);
  if (source === null) return result;

  const { requirements, error } = readRequirements(source);
  if (!requirements) return { ...result, problems: [error ?? 'O requisitos.yaml não pôde ser lido.'] };
  const names = new Set<string>();
  const sections = SECTIONS.map(({ field }) => requirements[field]);
  for (const list of [...sections, requirements.questions, requirements.removed]) {
    for (const item of list) {
      if (item.origin) names.add(item.origin.meeting);
    }
  }
  const meetings = await deps.files.meetingSegments(dir, names);
  result.problems = checkRequirements(requirements, meetings).map((p) => (p.id ? `${p.id}: ${p.message}` : p.message));
  const markdown = requirementsMarkdown(requirements, meetings);
  if ((await deps.files.read(dir, REQUIREMENTS_FILES.document)) !== markdown) {
    await deps.files.write(dir, REQUIREMENTS_FILES.document, markdown);
    result.written.push(REQUIREMENTS_FILES.document);
  }
  return result;
}
