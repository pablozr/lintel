import type { DraftLine, Track } from '../../../../shared/contracts';

/** Uma palavra do motor ao vivo, em segundos desde o início da gravação. */
export interface LiveWord {
  text: string;
  start: number;
  end: number;
}

/**
 * O que o motor ouviu (ADR-0050). `firmes` não mudam mais e se somam às anteriores; `provisorias` são o
 * palpite do momento e trocam o palpite anterior inteiro; `fim` é a pausa em que a pessoa terminou a frase.
 */
export type LiveEvent = { type: 'firmes' | 'provisorias'; words: readonly LiveWord[] } | { type: 'fim'; at: number };

/** Silêncio, em segundos, a partir do qual a fala seguinte ganha linha própria. */
export const LINE_PAUSE_S = 1.2;
/** Uma fala longa quebra no fim da frase depois daqui, e em qualquer palavra no dobro. */
export const LINE_CHARS = 200;

interface OpenLine extends DraftLine {
  /** Onde terminou a última palavra firme. */
  end: number | null;
  /** Onde o motor viu o fim da frase. */
  closedAt: number | null;
}

/** As linhas ao vivo de uma gravação: a aberta de cada trilha e as que mudaram desde a última entrega. */
export class LiveLines {
  private count = 0;
  private readonly open = new Map<Track, OpenLine>();
  private readonly changed = new Map<string, OpenLine>();

  /** `speaker` é o falante que uma linha nova mostra: null quando o microfone pega todo mundo. */
  hear(track: Track, speaker: Track | null, events: readonly LiveEvent[]): void {
    for (const event of events) {
      if (event.type === 'fim') {
        const line = this.open.get(track);
        if (line) line.closedAt = event.at;
      } else if (event.type === 'firmes') {
        for (const word of event.words) this.keep(track, speaker, word);
      } else this.guess(track, speaker, event.words);
    }
  }

  /** Apaga o palpite da trilha: o motor parou de ouvi-la, e ninguém vai confirmá-lo. */
  drop(track: Track): void {
    this.guess(track, null, []);
    this.open.delete(track);
  }

  /** As linhas novas ou alteradas. Sem texto firme nem provisório, a tela tira a linha. */
  take(): DraftLine[] {
    const lines = [...this.changed.values()].map(({ id, track, at, text, partial }) => ({ id, track, at, text, partial }));
    this.changed.clear();
    return lines;
  }

  private keep(track: Track, speaker: Track | null, word: LiveWord): void {
    const line = this.lineFor(track, speaker, word);
    line.text = line.text ? `${line.text} ${word.text}` : word.text;
    line.partial = '';
    line.end = word.end;
    this.changed.set(line.id, line);
  }

  private guess(track: Track, speaker: Track | null, words: readonly LiveWord[]): void {
    const partial = words.map((w) => w.text).join(' ');
    const line = words[0] ? this.lineFor(track, speaker, words[0]) : this.open.get(track);
    if (!line || line.partial === partial) return;
    line.partial = partial;
    this.changed.set(line.id, line);
    // Era só um palpite, e o motor desistiu dele: a próxima fala começa outra linha.
    if (!line.text && !partial) this.open.delete(track);
  }

  private lineFor(track: Track, speaker: Track | null, word: LiveWord): OpenLine {
    const current = this.open.get(track);
    if (current && !startsNew(current, word)) return current;
    if (current?.partial) {
      current.partial = '';
      this.changed.set(current.id, current);
    }
    const line: OpenLine = { id: `${track}-${++this.count}`, track: speaker, at: word.start, text: '', partial: '', end: null, closedAt: null };
    this.open.set(track, line);
    return line;
  }
}

function startsNew(line: OpenLine, word: LiveWord): boolean {
  if (line.end === null) return false;
  if (line.closedAt !== null && word.start >= line.closedAt) return true;
  if (word.start - line.end >= LINE_PAUSE_S) return true;
  return line.text.length >= LINE_CHARS && (/[.?!]$/.test(line.text) || line.text.length >= LINE_CHARS * 2);
}
