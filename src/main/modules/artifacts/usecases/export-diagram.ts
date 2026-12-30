import type { DiagramFormat } from '../../../../shared/contracts';
import { diagramHtml } from '../domain/diagram-page';
import type { ArtifactsDeps } from '../ports';
import { exportFileName } from './export-pdf';

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47];

export function assertPng(data: unknown): asserts data is Uint8Array {
  if (!(data instanceof Uint8Array) || PNG_SIGNATURE.some((b, i) => data[i] !== b)) throw new Error('A imagem do diagrama não é um PNG.');
}

/** Grava o diagrama que a tela desenhou (ADR-0012). O PDF sai do mesmo SVG, numa página só. */
export async function exportDiagram(
  deps: ArtifactsDeps,
  projectId: string,
  format: DiagramFormat,
  data: string | Uint8Array,
  view = '',
): Promise<string | null> {
  if (format === 'png') assertPng(data);
  else if (typeof data !== 'string' || !data.startsWith('<svg')) throw new Error('O diagrama não é um SVG.');

  const { projectName, versions } = await deps.stages.stage(projectId, 'arquitetura');
  const target = await deps.pdf.choose(exportFileName(projectName, `diagrama ${view.slice(0, 60)}`.trim(), versions.length, format));
  if (!target) return null;
  let bytes: Uint8Array;
  if (typeof data !== 'string') bytes = data;
  else if (format === 'pdf') bytes = await deps.printer.print(diagramHtml(projectName, data, view), '<span></span>');
  else bytes = new TextEncoder().encode(data);
  await deps.pdf.write(target, bytes);
  return target;
}
