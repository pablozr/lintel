import { SAMPLE_RATE } from '../../../../shared/contracts';
import { addPeaks, WAVEFORM_BARS, waveformHeights } from '../domain/playback';
import type { MeetingsDeps } from '../ports';
import { meetingTracks } from './read-meeting-audio';

/** Lê as trilhas em blocos de 30 s: uma reunião longa não vai inteira para a memória. */
const BLOCK_SAMPLES = 30 * SAMPLE_RATE;

/** A onda da reunião para a faixa de reprodução da transcrição: a altura de cada barra, de 0 a 1. */
export async function readMeetingWaveform(deps: MeetingsDeps, projectId: string, meetingId: string): Promise<number[]> {
  const { paths, samples } = await meetingTracks(deps, projectId, meetingId);
  const peaks = new Float32Array(WAVEFORM_BARS);
  if (samples === 0) return waveformHeights(peaks);
  for (const path of paths)
    for (let from = 0; from < samples; from += BLOCK_SAMPLES)
      addPeaks(peaks, await deps.files.readSamples(path, BLOCK_SAMPLES, from), from, samples);
  return waveformHeights(peaks);
}
