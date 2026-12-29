// O Parakeet TDT direto no ONNX Runtime, com o encoder na placa de vídeo pelo DirectML (ADR-0039).
// O DirectML é a camada de GPU do Windows: serve para AMD, Intel e NVIDIA, sem CUDA. O resto do modelo
// é pequeno e fica na CPU, porque cada ida à placa custaria mais que a conta.
//
// O `run` do ONNX Runtime trava a thread que o chama. Por isso são três classes: o worker põe cada
// metade do encoder numa thread e o texto em outra, e as três trabalham ao mesmo tempo.
import { readFile } from 'node:fs/promises';
import { InferenceSession, Tensor } from 'onnxruntime-node';
import type { TokenResult } from '../domain/chunks';
import { decodeTdt, type Joint } from '../domain/tdt-decode';
import { ENCODER_BATCH, ENCODER_CUT, ENCODER_FRAMES, ENCODER_INPUTS, ENCODER_WIDTH, MEL_BANDS } from './gpu-batches';
import { CUT_VALUE } from './onnx-edit';
import { onCpu, onGpuWithoutFusion } from './onnx-options';

const STATE_WIDTH = 640;
const STATE_LAYERS = 2;

/** Um lote pronto para o encoder: a faixa mel de até `ENCODER_BATCH` pedaços. */
export interface MelBatch {
  chunks: number;
  values: Float32Array<ArrayBuffer>;
  lengths: BigInt64Array<ArrayBuffer>;
}

/** Um pedaço já codificado: `frames` linhas de `ENCODER_WIDTH`. */
export interface EncodedChunk {
  frames: number;
  values: Float32Array<ArrayBuffer>;
}

/** A placa compila na primeira passada: cada metade faz a sua ao abrir, as duas ao mesmo tempo. */
const SILENT_BATCH: MelBatch = {
  chunks: ENCODER_BATCH,
  values: new Float32Array(ENCODER_BATCH * MEL_BANDS * ENCODER_FRAMES),
  lengths: new BigInt64Array(ENCODER_BATCH).fill(BigInt(ENCODER_FRAMES)),
};

/** A primeira metade do encoder, na placa. */
export class EncoderStart {
  private constructor(private readonly session: InferenceSession) {}

  static async open(path: string): Promise<EncoderStart> {
    const start = new EncoderStart(await InferenceSession.create(path, onGpuWithoutFusion));
    await start.run(SILENT_BATCH);
    return start;
  }

  async run({ values, lengths }: MelBatch): Promise<Float32Array> {
    const output = await this.session.run(encoderInputs(values, lengths));
    return output[CUT_VALUE]!.data as Float32Array;
  }
}

/** A segunda metade, na placa. */
export class EncoderEnd {
  private constructor(private readonly session: InferenceSession) {}

  static async open(path: string): Promise<EncoderEnd> {
    const end = new EncoderEnd(await InferenceSession.create(path, onGpuWithoutFusion));
    await end.run(SILENT_BATCH, new Float32Array(ENCODER_CUT.shape.reduce((size, side) => size * side)));
    return end;
  }

  async run({ chunks, lengths }: Omit<MelBatch, 'values'>, half: Float32Array): Promise<EncodedChunk[]> {
    const output = await this.session.run({
      // Da faixa mel, esta metade só usa o tamanho, para montar as máscaras.
      ...encoderInputs(SILENT_BATCH.values, lengths),
      [CUT_VALUE]: new Tensor('float32', half, ENCODER_CUT.shape),
    });
    const values = output['outputs']!.data as Float32Array;
    const width = output['outputs']!.dims[2]!;
    const encodedLengths = output['encoded_lengths']!.data as BigInt64Array;
    return Array.from({ length: chunks }, (_, row) => {
      const frames = Number(encodedLengths[row]);
      return { frames, values: transposed(values, row * ENCODER_WIDTH * width, width, frames) };
    });
  }
}

const encoderInputs = (mel: Float32Array, lengths: BigInt64Array) => ({
  audio_signal: new Tensor('float32', mel, ENCODER_INPUTS.audio_signal),
  length: new Tensor('int64', lengths, ENCODER_INPUTS.length),
});

/** O começo e o fim: do áudio para a faixa mel, e da saída do encoder para os tokens. */
export class ParakeetText {
  private constructor(
    private readonly mel: InferenceSession,
    private readonly decoderJoint: InferenceSession,
    private readonly vocabulary: readonly string[],
  ) {}

  static async open(models: { mel: string; decoderJoint: string; tokens: string }, threads: number): Promise<ParakeetText> {
    const [mel, decoderJoint, tokens] = await Promise.all([
      InferenceSession.create(models.mel, onCpu(threads)),
      InferenceSession.create(models.decoderJoint, onCpu(threads)),
      readFile(models.tokens, 'utf8'),
    ]);
    return new ParakeetText(mel, decoderJoint, readVocabulary(tokens));
  }

  /** Até `ENCODER_BATCH` pedaços de no máximo 10,3 s. */
  async listen(chunks: readonly Float32Array[]): Promise<MelBatch> {
    const width = Math.max(...chunks.map((chunk) => chunk.length));
    const waves = new Float32Array(chunks.length * width);
    chunks.forEach((chunk, row) => waves.set(chunk, row * width));
    const output = await this.mel.run({
      waveforms: new Tensor('float32', waves, [chunks.length, width]),
      waveforms_lens: new Tensor('int64', BigInt64Array.from(chunks, (chunk) => BigInt(chunk.length)), [chunks.length]),
    });
    const melFrames = output['features']!.dims[2]!;
    const features = output['features']!.data as Float32Array;
    const featureLengths = output['features_lens']!.data as BigInt64Array;
    if (chunks.some((_, row) => Number(featureLengths[row]) > ENCODER_FRAMES)) throw new Error('Pedaço maior que a entrada do encoder.');

    const values = new Float32Array(ENCODER_BATCH * MEL_BANDS * ENCODER_FRAMES);
    // Uma linha sem pedaço leva silêncio curto: comprimento zero daria divisão por zero no modelo.
    const lengths = new BigInt64Array(ENCODER_BATCH).fill(16n);
    chunks.forEach((_, row) => {
      lengths[row] = featureLengths[row]!;
      for (let band = 0; band < MEL_BANDS; band++) {
        const line = row * MEL_BANDS + band;
        const from = line * melFrames;
        values.set(features.subarray(from, from + Math.min(melFrames, ENCODER_FRAMES)), line * ENCODER_FRAMES);
      }
    });
    return { chunks: chunks.length, values, lengths };
  }

  write(encoded: readonly EncodedChunk[]): Promise<TokenResult[]> {
    return decodeTdt(encoded, this.joint, this.vocabulary);
  }

  private readonly joint: Joint = async ({ encoder, targets, states }) => {
    const rows = targets.length;
    const stateSize = [STATE_LAYERS, rows, STATE_WIDTH];
    const output = await this.decoderJoint.run({
      encoder_outputs: new Tensor('float32', encoder, [rows, ENCODER_WIDTH, 1]),
      targets: new Tensor('int32', targets, [rows, 1]),
      target_length: new Tensor('int32', new Int32Array(rows).fill(1), [rows]),
      input_states_1: new Tensor('float32', states[0], stateSize),
      input_states_2: new Tensor('float32', states[1], stateSize),
    });
    return {
      logits: output['outputs']!.data as Float32Array,
      states: [output['output_states_1']!.data as Float32Array, output['output_states_2']!.data as Float32Array],
    };
  };
}

/** Do formato do encoder (canal, quadro) para o do decoder (quadro, canal), só os quadros válidos. */
function transposed(values: Float32Array, offset: number, width: number, frames: number): Float32Array<ArrayBuffer> {
  const out = new Float32Array(frames * ENCODER_WIDTH);
  for (let channel = 0; channel < ENCODER_WIDTH; channel++) {
    for (let frame = 0; frame < frames; frame++) out[frame * ENCODER_WIDTH + channel] = values[offset + channel * width + frame]!;
  }
  return out;
}

/**
 * O `▁` marca começo de palavra: vira espaço, como no `OfflineRecognizer` do sherpa-onnx. O `<unk>` é um
 * sinal que o modelo não sabe escrever, quase sempre pontuação: não vira texto.
 */
export function readVocabulary(source: string): string[] {
  return source
    .trimEnd()
    .split(/\r?\n/)
    .map((line) => line.slice(0, line.lastIndexOf(' ')))
    .map((token) => (token === '<unk>' ? '' : token.replaceAll('▁', ' ')));
}
