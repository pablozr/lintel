export const hunchChannels = {
  ask: 'hunch:ask',
  answer: 'hunch:answer',
  skip: 'hunch:skip',
  mute: 'hunch:mute',
  clear: 'hunch:clear',
  beside: 'hunch:beside',
} as const;

/** Uma pergunta do palpite privado (ADR-0054). */
export interface Hunch {
  question: string;
  options: string[];
}

/** As perguntas ainda abertas de uma geração da arquitetura. */
export interface HunchRound {
  runId: string;
  open: Hunch[];
}

export interface AnsweredHunch extends Hunch {
  answer: string;
}

/** O palpite da pessoa para uma decisão da arquitetura. */
export interface DecisionHunch {
  /** `D-01`. */
  decision: string;
  question: string;
  answer: string;
}

export interface HunchesBeside {
  /** As decisões a que os palpites foram ligados (`decisionsVersion`). Com outras na tela, eles não valem. */
  version: string;
  hunches: DecisionHunch[];
}

/** O palpite privado: fica só no banco do app, e nenhum agente o lê. */
export interface HunchApi {
  /** As perguntas da geração em curso, ou null quando não há o que perguntar. Nunca falha por causa do provedor. */
  ask(projectId: string): Promise<HunchRound | null>;
  /** `choice` null é "Não sei". Devolve o que ainda falta, ou null se acabou. */
  answer(runId: string, question: string, choice: string | null): Promise<HunchRound | null>;
  /** Descarta o que falta nesta geração. */
  skip(runId: string): Promise<void>;
  /** Não pergunta mais neste projeto. */
  mute(projectId: string): Promise<void>;
  /** Apaga os palpites de todos os projetos. False: saíram do app, mas uma cópia pode ter ficado no disco. */
  clear(): Promise<boolean>;
  /** O palpite de cada decisão, para mostrar só a quem respondeu. Espera a ligação em curso; com a opção desligada, null. */
  beside(projectId: string): Promise<HunchesBeside | null>;
}
