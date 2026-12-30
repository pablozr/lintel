import type { DiagramPositions } from '../../../../shared/diagram-positions';
import { POSITIONS_FILE, readPositions } from '../domain/positions';
import type { ArtifactsDeps } from '../ports';

const MAX_POSITIONS_BYTES = 1024 * 1024;

/**
 * Só "não existe" conta como sem posições. Uma falha de leitura vira problema: tratada como vazio, o
 * próximo arraste gravaria o arquivo só com uma caixa e apagaria o lugar das outras.
 */
export async function readDiagramPositions(
  deps: Pick<ArtifactsDeps, 'files'>,
  dir: string,
): Promise<{ source: string | null; positions: DiagramPositions; problem: string | null }> {
  try {
    const bytes = await deps.files.readBytes(dir, POSITIONS_FILE, MAX_POSITIONS_BYTES);
    const source = bytes && new TextDecoder().decode(bytes);
    return { source, ...readPositions(source) };
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return { source: null, ...readPositions(null), problem: `Não deu para ler ${POSITIONS_FILE}: ${reason}` };
  }
}
