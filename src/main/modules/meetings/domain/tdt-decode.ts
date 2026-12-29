import type { TokenResult } from './chunks';

// A decodificação do Parakeet TDT: a cada passo o modelo diz o próximo token e quantos quadros pular.
// A busca é gulosa (fica sempre com o mais provável), como a do sherpa-onnx sem vocabulário.

const BLANK = 8_192;
/** Os cinco últimos valores são o pulo: de 0 a 4 quadros. */
const DURATIONS = 5;
const LOGITS = BLANK + 1 + DURATIONS;
const ENCODER_WIDTH = 1_024;
const STATE_WIDTH = 640;
const LAYERS = 2;
const STATE_SIZE = LAYERS * STATE_WIDTH;
/** Um quadro do encoder são 8 quadros de 10 ms. */
const FRAME_SECONDS = 0.08;
/** Sem este teto, um quadro ruim poderia gerar tokens para sempre. */
const MAX_TOKENS_PER_FRAME = 5;

export interface JointStep {
  /** Uma linha de `ENCODER_WIDTH` por pedaço vivo. */
  encoder: Float32Array;
  /** O último token de cada pedaço. */
  targets: Int32Array;
  /** Os dois estados da rede que lembra o texto, no formato [camada, pedaço, largura]. */
  states: [Float32Array, Float32Array];
}

export type Joint = (step: JointStep) => Promise<{ logits: Float32Array; states: [Float32Array, Float32Array] }>;

interface Row {
  frames: number;
  values: Float32Array;
  frame: number;
  emitted: number;
  last: number;
  states: [Float32Array, Float32Array];
  tokens: string[];
  timestamps: number[];
  durations: number[];
}

/**
 * Decodifica todos os pedaços no mesmo passo: uma chamada ao modelo avança um passo em cada um. Um
 * pedaço não enxerga o outro, então o resultado é o mesmo de decodificar um por vez.
 */
export async function decodeTdt(chunks: readonly { frames: number; values: Float32Array }[], joint: Joint, vocabulary: readonly string[]): Promise<TokenResult[]> {
  const rows: Row[] = chunks.map(({ frames, values }) => ({
    frames,
    values,
    frame: 0,
    emitted: 0,
    last: BLANK,
    states: [new Float32Array(STATE_SIZE), new Float32Array(STATE_SIZE)],
    tokens: [],
    timestamps: [],
    durations: [],
  }));
  for (let live = rows.filter((row) => row.frames > 0); live.length; live = live.filter((row) => row.frame < row.frames)) {
    const { logits, states } = await joint(gather(live));
    live.forEach((row, i) => advance(row, i, live.length, logits, states, vocabulary));
  }
  return rows.map(({ tokens, timestamps, durations }) => ({ tokens, timestamps, durations }));
}

function gather(live: readonly Row[]): JointStep {
  const count = live.length;
  const encoder = new Float32Array(count * ENCODER_WIDTH);
  const states: [Float32Array, Float32Array] = [new Float32Array(count * STATE_SIZE), new Float32Array(count * STATE_SIZE)];
  live.forEach((row, i) => {
    encoder.set(row.values.subarray(row.frame * ENCODER_WIDTH, (row.frame + 1) * ENCODER_WIDTH), i * ENCODER_WIDTH);
    states.forEach((all, which) => {
      for (let layer = 0; layer < LAYERS; layer++) {
        const own = row.states[which]!.subarray(layer * STATE_WIDTH, (layer + 1) * STATE_WIDTH);
        all.set(own, (layer * count + i) * STATE_WIDTH);
      }
    });
  });
  return { encoder, targets: Int32Array.from(live, (row) => row.last), states };
}

function advance(row: Row, index: number, count: number, logits: Float32Array, states: readonly Float32Array[], vocabulary: readonly string[]): void {
  const token = strongest(logits, index * LOGITS, BLANK + 1);
  let skip = strongest(logits, index * LOGITS + BLANK + 1, DURATIONS);
  if (token !== BLANK) {
    row.tokens.push(vocabulary[token] ?? '');
    row.timestamps.push(row.frame * FRAME_SECONDS);
    row.durations.push(skip * FRAME_SECONDS);
    row.last = token;
    // O estado só anda quando sai um token: o silêncio não muda o texto lembrado.
    row.states.forEach((own, which) => {
      for (let layer = 0; layer < LAYERS; layer++) {
        const from = (layer * count + index) * STATE_WIDTH;
        own.set(states[which]!.subarray(from, from + STATE_WIDTH), layer * STATE_WIDTH);
      }
    });
    row.emitted++;
  }
  if (skip === 0 && (token === BLANK || row.emitted >= MAX_TOKENS_PER_FRAME)) skip = 1;
  if (skip > 0) row.emitted = 0;
  row.frame += skip;
}

function strongest(values: Float32Array, start: number, count: number): number {
  let best = 0;
  for (let i = 1; i < count; i++) if (values[start + i]! > values[start + best]!) best = i;
  return best;
}
