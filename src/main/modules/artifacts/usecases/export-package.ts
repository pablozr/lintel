import { dependencyCheckFiles } from '../domain/dependency-rules';
import { REQUIREMENTS_FILES } from '../domain/requirements';
import { ROADMAP_FILES } from '../domain/roadmap';
import type { ArtifactsDeps } from '../ports';
import { assertPng } from './export-diagram';
import { exportFileName, printDocument } from './export-pdf';
import { inspectRoadmap, roadmapDocuments } from './load-roadmap';
import { readPdfTemplate } from './read-pdf-template';

/**
 * O pacote para os devs: requisitos em PDF, diagrama, roadmap, ADRs e AGENTS.md num zip que se
 * descompacta na raiz do repositório. Com regra de dependência numa ADR aceita, vai também o que a
 * cobra na CI (ADR-0047). Só entra o que está aqui, nunca áudio (ADR-0018). Os problemas
 * da checagem não impedem: a tela já os mostra. Um arquivo que falta, sim.
 */
export async function exportPackage(deps: ArtifactsDeps, projectId: string, png: Uint8Array): Promise<string | null> {
  assertPng(png);
  const { dir, projectName, versions } = await deps.stages.stage(projectId, 'roadmap');
  const found = await inspectRoadmap(deps, dir);
  const missing = [
    ...((await deps.files.read(dir, REQUIREMENTS_FILES.document)) === null ? [REQUIREMENTS_FILES.document] : []),
    ...(found.adrs ? [] : ['adr/adrs.yaml']),
    ...(found.roadmap ? [] : [ROADMAP_FILES.source]),
  ];
  if (missing.length) throw new Error(`Falta para o pacote, ou não pôde ser lido: ${missing.join(', ')}.`);

  // Um modelo com erro avisa antes de a pessoa escolher onde salvar.
  await readPdfTemplate(deps, dir);

  const target = await deps.pdf.choose(exportFileName(projectName, 'pacote', versions.length, 'zip'));
  if (!target) return null;
  const documents = roadmapDocuments(found);
  if (found.ownAgents) documents.set(ROADMAP_FILES.agents, found.ownAgents);
  for (const [path, content] of dependencyCheckFiles(found.adrs?.adrs ?? [])) documents.set(path, content);
  const pdf = await printDocument(deps, projectId, 'requisitos', 'requisitos.md');
  const text = new TextEncoder();
  await deps.pdf.write(
    target,
    deps.zip([
      { path: 'requisitos.pdf', bytes: pdf },
      { path: 'arquitetura.png', bytes: png },
      ...[...documents].map(([path, content]) => ({ path, bytes: text.encode(content) })),
    ]),
  );
  return target;
}
