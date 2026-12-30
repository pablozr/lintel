import type { ChosenTranscript } from '../../../../shared/contracts';
import { MAX_VTT_BYTES, parseVtt, vttTooLarge, vttTranscript } from '../domain/vtt';
import type { MeetingsDeps } from '../ports';

/**
 * Abre o seletor e lê o VTT escolhido. Ele fica na memória até a pessoa confirmar a data: o arquivo é
 * lido uma vez, e o caminho não sai do processo principal. Arquivo recusado aqui não cria nada.
 */
export async function chooseTranscript(deps: MeetingsDeps, projectId: string): Promise<ChosenTranscript | null> {
  deps.pendingImports.delete(projectId);
  const file = await deps.transcriptFile.choose(MAX_VTT_BYTES);
  if (!file) return null;
  if (!file.bytes) throw vttTooLarge();
  deps.pendingImports.set(projectId, vttTranscript(parseVtt(file.bytes)));
  return { fileName: file.name, modifiedAt: file.modifiedAt };
}
