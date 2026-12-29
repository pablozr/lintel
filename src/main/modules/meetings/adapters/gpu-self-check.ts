// Confere, ao abrir o modelo, se a placa faz a mesma conta que a CPU. Um driver com defeito não dá
// erro: devolve números errados, e a transcrição sairia com texto inventado. Já aconteceu aqui, com a
// fusão de grafo do DirectML. A entrada é um desenho fixo de senos, sem áudio de ninguém.

/** A referência veio da CPU, com o mesmo modelo. A placa boa dá 0,99999; a fusão errada dava 0,21. */
const MIN_COSINE = 0.99;

/** Os 1.024 canais do encoder, de 16 em 16, no quadro 60. */
export const ENCODER_REFERENCE = [
  -0.0019, -0.0069, 0.0692, -0.0266, 0.0172, -0.0379, -0.0142, -0.0099, -0.0218, -0.0092, -0.0287, 0.0184, -0.0748, 0.0018, -0.0088, -0.1096,
  0.0473, -0.0356, 0.0352, 0.1788, -0.0246, 0.0032, 0.0035, 0.0278, 0.0244, -0.1036, -0.0014, -0.0201, -0.0042, -0.0097, 0.0136, -0.0098,
  0.0048, 0.0106, 0.0079, -0.0307, 0.0035, 0.0083, -0.0382, -0.0075, -0.0097, -0.0355, 0.0479, 0.0266, -0.0673, -0.0051, -0.0215, -0.0056,
  0.0302, -0.0007, -0.0397, 0.0093, 0.0453, 0.0297, 0.011, -0.0502, 0.1271, 0.001, 0.01, 0.0105, -0.1465, 0.0959, -0.0381, 0.0186,
];
export const REFERENCE_FRAME = 60;
export const REFERENCE_CHANNEL_STEP = 16;

/** O desenho de teste, igual em todas as linhas do lote. */
export function checkPattern(rows: number, bands: number, frames: number): Float32Array<ArrayBuffer> {
  const out = new Float32Array(rows * bands * frames);
  for (let i = 0; i < out.length; i++) {
    const frame = i % frames;
    const band = Math.floor(i / frames) % bands;
    out[i] = Math.sin(band * 0.31 + frame * 0.017) + Math.sin(frame * 0.23 + band * band * 0.011);
  }
  return out;
}

export function assertSameResult(model: string, result: ArrayLike<number>, reference: ArrayLike<number>): void {
  let dot = 0;
  let own = 0;
  let expected = 0;
  for (let i = 0; i < reference.length; i++) {
    dot += result[i]! * reference[i]!;
    own += result[i]! ** 2;
    expected += reference[i]! ** 2;
  }
  const cosine = dot / Math.sqrt(own * expected);
  // Escrito assim para um NaN também reprovar.
  if (!(cosine >= MIN_COSINE)) throw new Error(`A placa de vídeo não confere com a CPU no ${model} (${cosine.toFixed(3)}).`);
}
