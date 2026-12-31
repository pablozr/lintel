import type { VoiceModels } from '../../../../shared/contracts';
import { FINAL_MODEL } from '../domain/benchmark';
import { LIVE_MODEL } from '../domain/live-draft';
import { voiceModels } from '../domain/voice-models';
import type { MeetingsDeps } from '../ports';

/**
 * Quanto falta baixar, por conjunto: o da passada final, o da reserva do ao vivo (que o benchmark da
 * primeira transcrição mede), o da separação de falantes e o do ao vivo. O VAD vem com os dois primeiros
 * e conta duas vezes: é 0,1%.
 */
export function missingModels(deps: MeetingsDeps): Promise<[final: number, reserve: number, speakers: number, live: number]> {
  return Promise.all([
    deps.transcriber.missing(FINAL_MODEL),
    deps.transcriber.missing(LIVE_MODEL),
    deps.diarizer.missing({ denoise: deps.denoise() }),
    deps.live.missing(),
  ]);
}

/** Se os modelos de voz já estão nesta máquina, e como vai o download. */
export async function readVoiceModels(deps: MeetingsDeps): Promise<VoiceModels> {
  const [final, reserve, speakers, live] = await missingModels(deps);
  return voiceModels(final + reserve + speakers, live, deps.modelDownload.current);
}
