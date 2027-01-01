export const hunchChannels = {
  ask: 'hunch:ask',
  answer: 'hunch:answer',
  skip: 'hunch:skip',
  mute: 'hunch:mute',
  clear: 'hunch:clear',
  answered: 'hunch:answered',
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
  /** O que a pessoa respondeu neste projeto, para mostrar só a ela. Com a opção desligada, nada. */
  answered(projectId: string): Promise<AnsweredHunch[]>;
}
