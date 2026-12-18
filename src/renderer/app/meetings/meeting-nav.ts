import { Injectable, signal } from '@angular/core';

/** Uma reunião aberta para ler, e o trecho citado, se alguém pediu um. */
export interface MeetingReading {
  projectId: string;
  meetingId: string;
  /** Segundos do trecho citado; `null` abre do começo, sem tocar. */
  at: number | null;
  /** Sobe a cada pedido: abrir o mesmo trecho de novo pula e toca outra vez. */
  seq: number;
}

/**
 * Leva a um trecho da reunião de qualquer lugar do app: a lista de reuniões, o tempo de uma nota
 * e, na fase 4, a origem de um requisito. O painel do artefato abre na aba Reunião com a
 * transcrição naquele ponto, a fala citada marcada e o áudio tocando dali.
 */
@Injectable({ providedIn: 'root' })
export class MeetingNav {
  readonly reading = signal<MeetingReading | null>(null);
  private seq = 0;

  open(projectId: string, meetingId: string, at: number | null = null): void {
    this.reading.set({ projectId, meetingId, at, seq: ++this.seq });
  }

  close(): void {
    this.reading.set(null);
  }
}
