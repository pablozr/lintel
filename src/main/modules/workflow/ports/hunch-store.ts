import type { AnsweredHunch, Hunch } from '../../../../shared/contracts';

/** Sem `answer`, ainda está aberta; null é "Não sei". */
export type StoredHunch = Hunch & { answer?: string | null };

/** A decisão que responde a uma pergunta do palpite. */
export interface HunchLink {
  question: string;
  decision: string;
}

/** Os palpites, só no SQLite do app: nunca na pasta do projeto (ADR-0054). */
export interface HunchStore {
  /** Marca a geração como já perguntada. False se ela já estava marcada. */
  claim(runId: string, projectId: string): boolean;
  /** As perguntas da geração, ou null se ela nunca foi marcada. */
  questions(runId: string): StoredHunch[] | null;
  save(runId: string, questions: readonly StoredHunch[]): void;
  /**
   * A geração em que a pessoa respondeu algo, ou null. `whole` garante que estão aqui todas as perguntas mostradas:
   * até a v0.2.3, "Pular" apagava as sem resposta, e a falta delas diria ao provedor o que foi pulado.
   */
  asked(projectId: string): { runId: string; questions: StoredHunch[]; whole: boolean } | null;
  answered(projectId: string): AnsweredHunch[];
  /** Marca a versão das decisões que foi ligada e esquece a anterior, mesmo que ela volte depois. False se já é a marcada. */
  claimLinks(runId: string, version: string): boolean;
  /** Não grava se a versão mudou ou se apagaram os palpites. */
  saveLinks(runId: string, version: string, links: readonly HunchLink[]): void;
  /** As ligações desta versão das decisões. Vazio se elas são de outra. */
  links(runId: string, version: string): HunchLink[];
  muted(projectId: string): boolean;
  mute(projectId: string): void;
  unmuteAll(): void;
  /** Apaga perguntas, respostas e ligações de todos os projetos, também do espaço livre do arquivo. False: outro programa lia o banco e sobrou texto no disco. */
  clear(): boolean;
}
