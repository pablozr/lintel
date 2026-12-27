// O tamanho dos lotes de cada modelo na placa. Fica separado dos motores porque o processo principal usa
// estes números para preparar os modelos, e ele não pode carregar o ONNX Runtime, que é nativo.

/** Quantos pedaços o encoder do Parakeet processa de uma vez, e quantos quadros de 10 ms cabem em cada um. */
export const ENCODER_BATCH = 4;
export const ENCODER_FRAMES = 1_030;
export const MEL_BANDS = 128;
export const ENCODER_WIDTH = 1_024;
export const ENCODER_INPUTS = { audio_signal: [ENCODER_BATCH, MEL_BANDS, ENCODER_FRAMES], length: [ENCODER_BATCH] };
/**
 * O encoder abre em duas metades ao mesmo tempo, cada uma na sua thread: 1,4 s em vez de 2,3 s, com a
 * mesma saída. O corte é na 12ª das 24 camadas, e entre elas passam 129 quadros de 80 ms por pedaço.
 */
export const ENCODER_CUT = { value: '/layers.11/norm_out/LayerNormalization_output_0', shape: [ENCODER_BATCH, 129, ENCODER_WIDTH] };

/**
 * O TitaNet, do menor lote para o maior: cada voz vai no primeiro em que cabe, porque o custo na placa
 * segue o tamanho do lote (19 ms com 5 s, 36 ms com 10 s). As falas longas vão de duas em duas.
 */
export const VOICE_BATCHES = [
  { rows: 8, frames: 504 },
  { rows: 8, frames: 1_008 },
  { rows: 2, frames: 3_008 },
] as const;
