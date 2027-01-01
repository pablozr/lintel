import { Injectable, signal } from '@angular/core';
import type { ProviderId, SendMessageInput, StageId } from '../../../shared/contracts';

export interface Destination {
  projectId: string;
  stage: StageId;
}

export const destinationKey = ({ projectId, stage }: Destination) => `${projectId}/${stage}`;

/** Um pedido da pessoa. Repetir é mandar este mesmo objeto, não o que a tela mostra agora. */
export interface Ask {
  at: Destination;
  /** O texto do campo que originou o pedido; null quando ele repete uma execução que falhou. */
  original: string | null;
  /** O que vai ao main. Null enquanto a tela ainda não sabe a skill e o provedor da etapa. */
  input: SendMessageInput | null;
}

/** Um envio cujo destino não se sabe: a chamada falhou, mas o pedido pode ter sido gravado. */
export interface Sending {
  ask: Ask;
  input: SendMessageInput;
  /** As mensagens da pessoa que já existiam antes do envio. */
  seen: ReadonlySet<string>;
  /** Uma leitura da conversa achou o pedido, nesta tela ou em outra. */
  arrived: boolean;
}

/** O composer de uma etapa: o que a pessoa escreveu e escolheu, e em que pé está o pedido dela. */
export interface Composer {
  text: string;
  /** O rascunho que deu lugar à revisão no campo. */
  kept: string;
  /** Null: a skill e o provedor da etapa. */
  skill: string | null;
  provider: ProviderId | null;
  /** O envio a caminho: quem sai e volta antes da resposta não envia o mesmo rascunho de novo. */
  sending: Ask | null;
  unsure: Sending | null;
  failed: { ask: Ask; detail: string } | null;
}

const EMPTY: Composer = { text: '', kept: '', skill: null, provider: null, sending: null, unsure: null, failed: null };

/**
 * O composer de cada etapa de cada projeto. Mora fora da conversa porque ir ao Início ou às
 * Configurações a destrói. Só na memória: o texto pode ser sensível e não vai ao disco.
 */
@Injectable({ providedIn: 'root' })
export class ChatDrafts {
  private readonly all = signal<ReadonlyMap<string, Composer>>(new Map());

  of(at: Destination): Composer {
    return this.all().get(destinationKey(at)) ?? EMPTY;
  }

  patch(at: Destination, change: Partial<Composer>): void {
    this.all.update((all) => new Map(all).set(destinationKey(at), { ...(all.get(destinationKey(at)) ?? EMPTY), ...change }));
  }

  /** O que a pessoa digitou. Apagar tudo com o erro à vista o dispensa; com o envio a caminho, ainda não há o que dispensar. */
  write(at: Destination, text: string): void {
    const { failed, sending } = this.of(at);
    const dismissed = !text.trim() && !sending && failed?.ask.original != null;
    this.patch(at, { text, ...(dismissed ? { failed: null } : {}) });
  }

  /** Ao abrir a etapa: a skill e o provedor escolhidos ficam só enquanto houver rascunho ou pedido esperando por eles. */
  open(at: Destination): void {
    const { text, kept, sending, unsure, failed } = this.of(at);
    if (!text && !kept && !sending && !unsure && !failed) this.patch(at, { skill: null, provider: null });
  }

  /** O pedido saiu: o campo fica com o rascunho que esperava. O que foi escrito depois do envio não se apaga. */
  sent(at: Destination, original: string | null): void {
    const { text, kept } = this.of(at);
    if (text === original) this.patch(at, { text: kept, kept: '' });
  }
}
