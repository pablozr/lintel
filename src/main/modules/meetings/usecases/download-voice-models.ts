import type { VoiceModels } from '../../../../shared/contracts';
import { readableText } from '../../../platform/errors';
import { FINAL_MODEL } from '../domain/benchmark';
import { LIVE_MODEL } from '../domain/live-draft';
import type { ModelDownload } from '../domain/voice-models';
import type { MeetingsDeps } from '../ports';
import { missingModels, readVoiceModels } from './read-voice-models';

/**
 * Baixa os modelos antes da primeira reunião, para ela não esperar por eles. Começa e volta na hora:
 * a tela acompanha pelo `readVoiceModels`. Pedir de novo com um download andando não abre outro.
 */
export async function downloadVoiceModels(deps: MeetingsDeps): Promise<VoiceModels> {
  if (!deps.modelDownload.current?.running) {
    const download: ModelDownload = { running: true, progress: 0, error: null };
    deps.modelDownload.current = download;
    void run(deps, download)
      .catch((error: unknown) => (download.error = readableText(error)))
      .finally(() => (download.running = false));
  }
  return readVoiceModels(deps);
}

async function run(deps: MeetingsDeps, download: ModelDownload): Promise<void> {
  const missing = await missingModels(deps);
  const total = missing.reduce((a, b) => a + b, 0);
  // Fechar o app no meio deixa o pedaço baixado no disco, e o próximo download continua dele.
  const { signal } = new AbortController();
  const steps = [
    (onProgress: (f: number) => void) => deps.transcriber.prepare(FINAL_MODEL, onProgress, signal),
    (onProgress: (f: number) => void) => deps.transcriber.prepare(LIVE_MODEL, onProgress, signal),
    (onProgress: (f: number) => void) => deps.diarizer.prepare({ denoise: deps.denoise() }, onProgress, signal),
    // Por último: é o único opcional, e uma falha nele não vira erro na tela. Parar uma gravação tenta de novo.
    (onProgress: (f: number) => void) =>
      deps.live.prepare(onProgress, signal).catch((error: unknown) => console.error('O texto ao vivo não baixou:', error)),
  ];
  let before = 0;
  for (const [i, step] of steps.entries()) {
    const bytes = missing[i] ?? 0;
    await step((fraction) => {
      if (total > 0) download.progress = (before + bytes * fraction) / total;
    });
    before += bytes;
  }
}
