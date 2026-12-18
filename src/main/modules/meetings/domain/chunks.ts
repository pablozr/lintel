import type { Span, Word } from './span';

/**
 * O Parakeet perde frases num trecho longo depois de uma troca de idioma (ADR-0026): até 10 s
 * não perdeu nenhuma.
 */
export const CHUNK_MAX_MS = 10_000;
/** Uma fala longa é cortada no ponto mais quieto entre este tempo e o máximo, nunca antes. */
const CHUNK_MIN_MS = 4_000;
/** Um silêncio deste tamanho fecha o pedaço mesmo que caiba mais: o modelo não gasta tempo nele. */
const CHUNK_GAP_MS = 2_000;
/** Folga em volta da fala, para não cortar a primeira e a última sílaba. */
const CHUNK_PAD_MS = 150;
/** O passo da busca pelo ponto mais quieto. */
export const QUIET_FRAME_MS = 50;

/**
 * Os pedaços da janela que vão ao Parakeet, um por vez: as falas do VAD juntas até `CHUNK_MAX_MS`,
 * cortadas no silêncio entre elas. Uma fala mais longa é cortada no ponto que `quietAt` diz ser o
 * mais quieto entre `CHUNK_MIN_MS` e `CHUNK_MAX_MS` depois do começo do pedaço. Sem falas, a
 * janela inteira vai em pedaços.
 */
export function planChunks(window: Span, speech: readonly Span[], quietAt: (fromMs: number, toMs: number) => number): Span[] {
  const spans = (speech.length ? speech : [window])
    .map((s) => ({ startMs: Math.max(window.startMs, s.startMs), endMs: Math.min(window.endMs, s.endMs) }))
    .filter((s) => s.endMs > s.startMs)
    .sort((a, b) => a.startMs - b.startMs);
  const chunks: Span[] = [];
  let current: Span | null = null;
  for (const span of spans) {
    if (current && span.endMs - current.startMs <= CHUNK_MAX_MS && span.startMs - current.endMs < CHUNK_GAP_MS) {
      current.endMs = span.endMs;
      continue;
    }
    if (current) chunks.push(current);
    let start = span.startMs;
    while (span.endMs - start > CHUNK_MAX_MS) {
      const cut = Math.min(Math.max(quietAt(start + CHUNK_MIN_MS, start + CHUNK_MAX_MS), start + CHUNK_MIN_MS), start + CHUNK_MAX_MS);
      chunks.push({ startMs: start, endMs: cut });
      start = cut;
    }
    current = { startMs: start, endMs: span.endMs };
  }
  if (current) chunks.push(current);
  // A folga só entra no silêncio: nunca passa da janela nem do meio do silêncio até o vizinho.
  const middle = (a: Span | undefined, b: Span | undefined) => (a && b ? Math.round((a.endMs + b.startMs) / 2) : null);
  return chunks.map((chunk, i) => ({
    startMs: Math.max(window.startMs, middle(chunks[i - 1], chunk) ?? -Infinity, chunk.startMs - CHUNK_PAD_MS),
    endMs: Math.min(window.endMs, middle(chunk, chunks[i + 1]) ?? Infinity, chunk.endMs + CHUNK_PAD_MS),
  }));
}

/**
 * O tempo, em ms desde `startMs` da amostra 0, do quadro de `QUIET_FRAME_MS` com menos energia
 * entre `fromMs` e `toMs`. `samples` é o áudio de 16 kHz a partir de `startMs`.
 */
export function quietestMs(samples: Int16Array, startMs: number, fromMs: number, toMs: number): number {
  const perMs = 16;
  const frame = QUIET_FRAME_MS * perMs;
  let best = fromMs;
  let bestEnergy = Infinity;
  for (let at = fromMs; at + QUIET_FRAME_MS <= toMs; at += QUIET_FRAME_MS) {
    const first = Math.round((at - startMs) * perMs);
    if (first < 0 || first + frame > samples.length) continue;
    let energy = 0;
    for (let i = first; i < first + frame; i++) energy += samples[i]! * samples[i]!;
    if (energy < bestEnergy) {
      bestEnergy = energy;
      best = at + QUIET_FRAME_MS / 2;
    }
  }
  return Math.round(best);
}

/** O que o `OfflineRecognizer` do sherpa-onnx devolve de um pedaço: tokens com início e duração em segundos. */
export interface TokenResult {
  tokens: readonly string[];
  timestamps: readonly number[];
  durations?: readonly number[];
}

/**
 * As palavras de um pedaço, com os tempos somados ao começo dele. Um token que começa com espaço
 * abre palavra; os outros (pedaços de palavra, pontuação) entram na anterior. O texto da palavra
 * guarda o espaço da frente, como o Whisper com `-sow`.
 */
export function tokenWords(result: TokenResult, offsetMs: number): Word[] {
  const words: Word[] = [];
  result.tokens.forEach((token, i) => {
    const startMs = Math.round(offsetMs + (result.timestamps[i] ?? 0) * 1000);
    const endMs = Math.round(startMs + (result.durations?.[i] ?? 0) * 1000);
    const last = words[words.length - 1];
    if (last && !token.startsWith(' ')) {
      last.text += token;
      last.endMs = Math.max(last.endMs, endMs);
    } else words.push({ startMs, endMs, text: token.startsWith(' ') ? token : ` ${token}` });
  });
  return words.filter((w) => w.text.trim());
}
