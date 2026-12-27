// O tamanho dos lotes de cada modelo na placa. Fica separado dos motores porque o processo principal usa
// estes números para preparar os modelos, e ele não pode carregar o ONNX Runtime, que é nativo.

/** Quantos pedaços o encoder do Parakeet processa de uma vez, e quantos quadros de 10 ms cabem em cada um. */
export const ENCODER_BATCH = 4;
export const ENCODER_FRAMES = 1_030;
export const MEL_BANDS = 128;
export const ENCODER_INPUTS = { audio_signal: [ENCODER_BATCH, MEL_BANDS, ENCODER_FRAMES], length: [ENCODER_BATCH] };

/** O TitaNet: quase toda voz cabe em 10 s; as falas longas vão de duas em duas. */
export const VOICE_BATCHES = {
  short: { rows: 8, frames: 1_008 },
  long: { rows: 2, frames: 3_008 },
} as const;
