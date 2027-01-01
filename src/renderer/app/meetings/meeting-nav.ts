import { Injectable, signal } from '@angular/core';
import type { MeetingsApi } from '../../../shared/contracts';
import { click } from '../core/last-click';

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
 * e, na fase 4, a origem de um requisito. A transcrição abre naquele ponto, com a fala citada
 * marcada e o áudio tocando dali: nas Fontes do painel, ou como documento na etapa Reunião.
 */
@Injectable({ providedIn: 'root' })
export class MeetingNav {
  readonly reading = signal<MeetingReading | null>(null);
  private seq = 0;
  /** Pergunta antes de perder o que a transcrição na tela tem por salvar; `true` quando não há nada. */
  guard: ((wanted: () => boolean) => true | Promise<boolean>) | null = null;
  /** Relê a transcrição na tela; registrada por ela, como o `guard`. */
  reload: (() => void) | null = null;
  /** O último pedido que tocou: outra transcrição que monte depois não o toca de novo. */
  played = 0;
  /** Avisos de importação ainda não firmes na tela do projeto deles. */
  private readonly importWarnings = new Map<string, string>();

  /** Nomes de falantes digitados e não salvos, por reunião: voltam quando ela reabre. */
  readonly typedNames = new Map<string, Record<string, string>>();

  keepImportWarning(projectId: string, warning: string): void {
    this.importWarnings.set(projectId, warning);
  }

  importWarning(projectId: string): string | null {
    return this.importWarnings.get(projectId) ?? null;
  }

  forgetImportWarning(projectId: string): void {
    this.importWarnings.delete(projectId);
  }

  open(projectId: string, meetingId: string, at: number | null = null, text: string | null = null): void {
    this.leaving(projectId, meetingId, () => this.reading.set({ projectId, meetingId, at, text, seq: ++this.seq }));
  }

  /** Chama `go` ao sair da reunião aberta para esta; se há algo por salvar, só depois de a pessoa aceitar perder. */
  leaving(projectId: string | null, meetingId: string | null, go: () => void): void {
    const wanted = click();
    const reading = this.reading();
    const same = reading?.projectId === projectId && reading?.meetingId === meetingId;
    const answer = same || !this.guard || this.guard(wanted);
    if (answer === true) go();
    else void answer.then((yes) => yes && wanted() && go());
  }

  /** Uma leitura atrasada não pode substituir outra reunião nem mostrar um erro nela. */
  async load(reading: MeetingReading, api: Pick<MeetingsApi, 'summary' | 'transcript'>) {
    const { projectId, meetingId } = reading;
    // Clicar de novo na mesma reunião troca o pedido, mas a leitura em curso continua valendo.
    const wanted = () => this.reading()?.projectId === projectId && this.reading()?.meetingId === meetingId;
    try {
      const [meeting, transcript] = await Promise.all([
        api.summary(projectId, meetingId),
        api.transcript(projectId, meetingId),
      ]);
      return wanted() ? { meeting, ...transcript } : null;
    } catch (error) {
      if (!wanted()) return null;
      throw error;
    }
  }

  /** A lista mudou a reunião (a transcrição saiu, o áudio foi apagado): se é a aberta, ela é relida. */
  touched(projectId: string, meetingId: string): void {
    const reading = this.reading();
    if (reading?.projectId === projectId && reading.meetingId === meetingId) this.reload?.();
  }

  close(): void {
    this.leaving(null, null, () => this.reading.set(null));
  }
}
