import { Injectable, signal, type WritableSignal } from '@angular/core';
import type { SendMessageInput } from '../../../shared/contracts';

/** Um envio cujo destino não se sabe: a chamada falhou, mas o pedido pode ter sido gravado. */
export interface Sending {
  input: SendMessageInput;
  /** O texto do campo que originou o pedido; null quando ele não veio do campo. */
  original: string | null;
  /** As mensagens da pessoa que já existiam antes do envio. */
  seen: ReadonlySet<string>;
}

/** Por que o pedido não saiu. */
export interface FailedSend {
  detail: string;
  /** Repetir é enviar o que está no campo; sem isto, é pedir de novo a execução que falhou. */
  fromField: boolean;
}

export type Texts = WritableSignal<ReadonlyMap<string, string>>;

/**
 * O que ficou escrito, ou a caminho, em cada etapa de cada projeto. Mora fora da conversa porque ir
 * ao Início ou às Configurações a destrói. Só na memória: o texto pode ser sensível e não vai ao disco.
 */
@Injectable({ providedIn: 'root' })
export class ChatDrafts {
  readonly text: Texts = signal(new Map());
  /** O rascunho que deu lugar à revisão no campo. */
  readonly kept: Texts = signal(new Map());
  /** Os destinos com envio a caminho: quem sai e volta antes da resposta não envia o mesmo rascunho de novo. */
  readonly outgoing = signal<ReadonlySet<string>>(new Set());
  /** O envio que ficou sem resposta: ao voltar à etapa, a conversa diz se ele chegou. */
  readonly unsure = new Map<string, Sending>();

  /** O envio que não saiu, até a pessoa enviar de novo ou apagar o texto. */
  readonly failed = signal<ReadonlyMap<string, FailedSend>>(new Map());

  fail(key: string, failure: FailedSend | null): void {
    const shown = failure && (!failure.fromField || this.text().get(key)?.trim());
    this.failed.update((all) => new Map([...[...all].filter(([k]) => k !== key), ...(shown ? [[key, failure] as const] : [])]));
  }

  write(texts: Texts, key: string, text: string): void {
    texts.update((all) => {
      const next = new Map(all);
      if (text) next.set(key, text);
      else next.delete(key);
      return next;
    });
    if (texts === this.text && !text.trim() && this.failed().get(key)?.fromField) this.fail(key, null);
  }

  /** O pedido saiu: o campo fica com o rascunho que esperava. O que foi escrito depois do envio não se apaga. */
  sent(key: string, original: string | null): void {
    if (this.text().get(key) !== original) return;
    this.write(this.text, key, this.kept().get(key) ?? '');
    this.write(this.kept, key, '');
  }
}
