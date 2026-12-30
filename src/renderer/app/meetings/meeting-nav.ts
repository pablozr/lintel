import { Injectable, signal } from '@angular/core';
import type { MeetingsApi } from '../../../shared/contracts';

/** Uma reunião aberta para ler, e o trecho citado, se alguém pediu um. */
export interface MeetingReading {
  projectId: string;
  meetingId: string;
  /** Segundos do trecho citado; `null` abre do começo, sem tocar. */
  at: number | null;
  /** O texto da fala achada pela busca, para marcar ela e não outra do mesmo instante. */
  text: string | null;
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
  /** Avisos de importação que ficaram sem tela: a pessoa trocou de projeto ou de etapa antes. */
  private readonly importWarnings = new Map<string, string>();

  keepImportWarning(projectId: string, warning: string): void {
    this.importWarnings.set(projectId, warning);
  }

  /** O aviso guardado do projeto, uma vez só. */
  takeImportWarning(projectId: string): string | null {
    const warning = this.importWarnings.get(projectId) ?? null;
    this.importWarnings.delete(projectId);
    return warning;
  }

  open(projectId: string, meetingId: string, at: number | null = null, text: string | null = null): void {
    this.reading.set({ projectId, meetingId, at, text, seq: ++this.seq });
  }

  /** Uma leitura atrasada não pode substituir a seleção atual nem mostrar um erro dela. */
  async load(reading: MeetingReading, api: Pick<MeetingsApi, 'summary' | 'transcript'>) {
    const { projectId, meetingId } = reading;
    try {
      const [meeting, transcript] = await Promise.all([
        api.summary(projectId, meetingId),
        api.transcript(projectId, meetingId),
      ]);
      return this.reading() === reading ? { meeting, ...transcript } : null;
    } catch (error) {
      if (this.reading() !== reading) return null;
      throw error;
    }
  }

  close(): void {
    this.reading.set(null);
  }
}
