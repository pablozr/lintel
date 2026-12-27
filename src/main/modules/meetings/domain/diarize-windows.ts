// A diarização por janelas do pyannote, como o sherpa-onnx a implementa, sem os modelos: quem fala
// em cada janela (segmentação) + a voz de cada um (embedding) → turnos do áudio inteiro. Os modelos
// ficam no adapter; aqui é só conta, igual à do sherpa para a troca de motor não mudar o resultado.

export const WINDOW_SAMPLES = 160_000;
const SAMPLE_RATE = 16_000;
/** Cada quadro da segmentação anda 270 amostras e enxerga 991. */
const FRAME_SHIFT = 270;
const FRAME_SPAN = 991;
const LOCAL_SPEAKERS = 3;
const CLASSES = 7;
/** As classes do modelo: silêncio, uma voz sozinha, duas ao mesmo tempo. */
const CLASS_SPEAKERS: readonly (readonly number[])[] = [[], [0], [1], [2], [0, 1], [0, 2], [1, 2]];
const MIN_ACTIVE_FRAMES = 10;
/** Menos fala limpa que isto e a voz não funda um falante: só entra no mais parecido. */
const MIN_CLUSTER_SAMPLES = 0.2 * WINDOW_SAMPLES;
const MIN_TURN_S = 0.3;
const MERGE_GAP_S = 0.5;

/** De uma amostra até outra, sem incluir a última. */
export type SampleRange = [start: number, end: number];

/** Uma voz dentro de uma janela, com os trechos em que ela fala sozinha. */
export interface LocalVoice {
  window: number;
  speaker: number;
  ranges: SampleRange[];
}

/** A classe mais provável de cada quadro de cada janela. */
export interface Segmentation {
  windows: number;
  frames: number;
  classes: Uint8Array;
}

export interface TurnSeconds {
  speaker: number;
  start: number;
  end: number;
}

/** Onde cada janela começa. A última pode passar do fim do áudio; o que falta vira silêncio. */
export function windowStarts(samples: number, hop: number): number[] {
  if (samples <= 0) return [];
  if (samples <= WINDOW_SAMPLES) return [0];
  const count = Math.ceil((samples - WINDOW_SAMPLES) / hop) + 1;
  return Array.from({ length: count }, (_, i) => i * hop);
}

export function strongestClasses(scores: Float32Array): Uint8Array {
  const classes = new Uint8Array(scores.length / CLASSES);
  for (let frame = 0; frame < classes.length; frame++) {
    let best = 0;
    for (let c = 1; c < CLASSES; c++) if (scores[frame * CLASSES + c]! > scores[frame * CLASSES + best]!) best = c;
    classes[frame] = best;
  }
  return classes;
}

const speakersAt = (s: Segmentation, window: number, frame: number) => CLASS_SPEAKERS[s.classes[window * s.frames + frame]!]!;

/**
 * As vozes que dá para reconhecer em cada janela: só os quadros em que uma pessoa fala sozinha.
 * `segmentation` pode ser um pedaço do áudio, que começa na janela `firstWindow`.
 */
export function localVoices(segmentation: Segmentation, hop: number, firstWindow = 0): LocalVoice[] {
  const { windows, frames } = segmentation;
  const voices: LocalVoice[] = [];
  const toSample = (window: number, frame: number) => Math.trunc((frame / frames) * WINDOW_SAMPLES + (firstWindow + window) * hop);
  for (let window = 0; window < windows; window++) {
    for (let speaker = 0; speaker < LOCAL_SPEAKERS; speaker++) {
      const ranges: SampleRange[] = [];
      let active = 0;
      let since = -1;
      for (let frame = 0; frame < frames; frame++) {
        const present = speakersAt(segmentation, window, frame);
        const alone = present.length === 1 && present[0] === speaker;
        if (alone) {
          active++;
          if (since < 0) since = frame;
        } else if (since >= 0) {
          ranges.push([toSample(window, since), toSample(window, frame)]);
          since = -1;
        }
      }
      if (since >= 0) ranges.push([toSample(window, since), toSample(window, frames - 1)]);
      if (active >= MIN_ACTIVE_FRAMES) voices.push({ window: firstWindow + window, speaker, ranges });
    }
  }
  return voices;
}

const spokenSamples = (ranges: readonly SampleRange[], samples: number) =>
  ranges.reduce((sum, [start, end]) => sum + Math.max(0, Math.min(end, samples) - start), 0);

function dot(a: ArrayLike<number>, b: ArrayLike<number>): number {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += a[i]! * b[i]!;
  return sum;
}

function unit(vector: ArrayLike<number>): Float64Array {
  const norm = Math.sqrt(dot(vector, vector)) || 1;
  return Float64Array.from(vector, (v) => v / norm);
}

/**
 * Agrupamento hierárquico de ligação completa (a distância entre dois grupos é a do par mais
 * distante), por cadeia de vizinhos: O(n²) no tempo e na memória. Devolve o grupo de cada vetor,
 * numerado pela ordem em que aparece.
 */
export function completeLinkage(vectors: readonly Float64Array[], groups: number, threshold: number): number[] {
  const n = vectors.length;
  const distance = new Float64Array(n * n);
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const d = Math.max(0, 1 - dot(vectors[i]!, vectors[j]!));
      distance[i * n + j] = d;
      distance[j * n + i] = d;
    }
  }
  const alive = Array.from({ length: n }, (_, i) => i);
  const merges: { a: number; b: number; height: number }[] = [];
  const chain: number[] = [];
  while (alive.length > 1) {
    if (!chain.length) chain.push(alive[0]!);
    const current = chain.at(-1)!;
    const previous = chain.at(-2);
    // No empate o anterior ganha, senão a cadeia não termina.
    let nearest = previous ?? -1;
    let height = previous === undefined ? Infinity : distance[current * n + previous]!;
    for (const other of alive) {
      if (other === current || distance[current * n + other]! >= height) continue;
      nearest = other;
      height = distance[current * n + other]!;
    }
    if (nearest !== previous) {
      chain.push(nearest);
      continue;
    }
    chain.length -= 2;
    merges.push({ a: current, b: nearest, height });
    alive.splice(alive.indexOf(nearest), 1);
    for (const other of alive) {
      if (other === current) continue;
      const farthest = Math.max(distance[current * n + other]!, distance[nearest * n + other]!);
      distance[current * n + other] = farthest;
      distance[other * n + current] = farthest;
    }
  }
  merges.sort((x, y) => x.height - y.height);
  const kept = groups > 0 ? merges.slice(0, Math.max(0, n - groups)) : merges.filter((m) => m.height < threshold);
  return numberGroups(n, kept);
}

function numberGroups(n: number, merges: readonly { a: number; b: number }[]): number[] {
  const parent = Array.from({ length: n }, (_, i) => i);
  const rootOf = (i: number): number => {
    while (parent[i] !== i) i = parent[i]!;
    return i;
  };
  for (const { a, b } of merges) parent[rootOf(a)] = rootOf(b);
  const numbers = new Map<number, number>();
  return parent.map((_, i) => {
    const root = rootOf(i);
    if (!numbers.has(root)) numbers.set(root, numbers.size);
    return numbers.get(root)!;
  });
}

/** Junta as vozes locais em falantes. As de pouca fala limpa só entram no grupo mais parecido. */
function groupVoices(voices: readonly LocalVoice[], embeddings: readonly ArrayLike<number>[], samples: number, clusters: Clusters): number[] {
  const units = embeddings.map(unit);
  const solid = voices.flatMap((voice, i) => (spokenSamples(voice.ranges, samples) >= MIN_CLUSTER_SAMPLES ? [i] : []));
  if (solid.length === voices.length || solid.length <= Math.max(2, clusters.count)) {
    return completeLinkage(units, clusters.count, clusters.threshold);
  }
  const solidGroups = completeLinkage(solid.map((i) => units[i]!), clusters.count, clusters.threshold);
  const sums = Array.from({ length: Math.max(...solidGroups) + 1 }, () => new Float64Array(units[0]!.length));
  solidGroups.forEach((group, i) => units[solid[i]!]!.forEach((v, k) => (sums[group]![k]! += v)));
  const centers = sums.map(unit);
  const known = new Map(solid.map((voice, i) => [voice, solidGroups[i]!]));
  return units.map((vector, i) => {
    const group = known.get(i);
    if (group !== undefined) return group;
    const scores = centers.map((center) => dot(vector, center));
    return scores.indexOf(Math.max(...scores));
  });
}

export interface Clusters {
  /** Quantas pessoas falam, ou -1 para o limiar decidir. */
  count: number;
  threshold: number;
}

/**
 * Os turnos do áudio inteiro. `embeddings[i]` é a voz de `voices[i]`, ou null quando o trecho é
 * curto demais para o modelo.
 */
export function assembleTurns(
  segmentation: Segmentation,
  voices: readonly LocalVoice[],
  embeddings: readonly (ArrayLike<number> | null)[],
  audio: { samples: number; hop: number },
  clusters: Clusters,
): TurnSeconds[] {
  if (audio.samples <= WINDOW_SAMPLES) return singleWindowTurns(segmentation, audio.samples);
  const usable = voices.flatMap((voice, i) => (embeddings[i] ? [{ voice, embedding: embeddings[i] }] : []));
  if (!usable.length) return [];
  const groups = groupVoices(usable.map((u) => u.voice), usable.map((u) => u.embedding), audio.samples, clusters);
  const groupOf = new Map(usable.map(({ voice }, i) => [voice.window * LOCAL_SPEAKERS + voice.speaker, groups[i]!]));
  return turnsOf(voteFrames(segmentation, groupOf, Math.max(...groups) + 1, audio));
}

/** Em cada quadro, quantas pessoas falam (média das janelas) e quais são (as mais votadas). */
function voteFrames(
  segmentation: Segmentation,
  groupOf: ReadonlyMap<number, number>,
  speakers: number,
  { samples, hop }: { samples: number; hop: number },
): boolean[][] {
  const { windows, frames } = segmentation;
  const total = Math.floor((WINDOW_SAMPLES + (windows - 1) * hop) / FRAME_SHIFT) + 1;
  const present = new Float64Array(total);
  const covered = new Float64Array(total);
  const votes = new Int32Array(total * speakers);
  for (let window = 0; window < windows; window++) {
    const start = Math.round((window * hop) / FRAME_SHIFT);
    for (let frame = 0; frame < frames && start + frame < total; frame++) {
      const locals = speakersAt(segmentation, window, frame);
      present[start + frame]! += locals.length;
      covered[start + frame]! += 1;
      const heard = new Set(locals.flatMap((speaker) => groupOf.get(window * LOCAL_SPEAKERS + speaker) ?? []));
      for (const group of heard) votes[(start + frame) * speakers + group]! += 1;
    }
  }
  const audible = Math.min(total, Math.floor(samples / FRAME_SHIFT) + 1);
  const active = Array.from({ length: speakers }, () => new Array<boolean>(audible).fill(false));
  for (let frame = 0; frame < audible; frame++) {
    const people = Math.trunc(present[frame]! / Math.max(1, covered[frame]!) + 0.5);
    if (!people) continue;
    const ranking = active.map((_, group) => group).sort((a, b) => votes[frame * speakers + b]! - votes[frame * speakers + a]!);
    for (const group of ranking.slice(0, people)) active[group]![frame] = true;
  }
  return active;
}

function singleWindowTurns(segmentation: Segmentation, samples: number): TurnSeconds[] {
  const audible = Math.min(Math.floor(samples / FRAME_SHIFT), segmentation.frames);
  return turnsOf(
    Array.from({ length: LOCAL_SPEAKERS }, (_, speaker) =>
      Array.from({ length: audible }, (_, frame) => speakersAt(segmentation, 0, frame).includes(speaker)),
    ),
  );
}

function turnsOf(active: readonly boolean[][]): TurnSeconds[] {
  const toSeconds = (frame: number) => (frame * FRAME_SHIFT + FRAME_SPAN / 2) / SAMPLE_RATE;
  const turns: TurnSeconds[] = [];
  active.forEach((frames, speaker) => {
    const own: TurnSeconds[] = [];
    let since = -1;
    const close = (frame: number) => {
      const turn = { speaker, start: toSeconds(since), end: toSeconds(frame) };
      const last = own.at(-1);
      if (last && turn.start - last.end < MERGE_GAP_S) last.end = turn.end;
      else own.push(turn);
      since = -1;
    };
    frames.forEach((speaking, frame) => {
      if (speaking && since < 0) since = frame;
      else if (!speaking && since >= 0) close(frame);
    });
    if (since >= 0) close(frames.length - 1);
    turns.push(...own.filter((turn) => turn.end - turn.start > MIN_TURN_S));
  });
  return turns.sort((a, b) => a.start - b.start);
}
