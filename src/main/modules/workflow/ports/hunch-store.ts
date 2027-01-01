import type { AnsweredHunch, Hunch } from '../../../../shared/contracts';

/** Sem `answer`, ainda está aberta; null é "Não sei". */
export type StoredHunch = Hunch & { answer?: string | null };

/** Os palpites, só no SQLite do app: nunca na pasta do projeto (ADR-0054). */
export interface HunchStore {
  /** Marca a geração como já perguntada. False se ela já estava marcada. */
  claim(runId: string, projectId: string): boolean;
  /** As perguntas da geração, ou null se ela nunca foi marcada. */
  questions(runId: string): StoredHunch[] | null;
  save(runId: string, questions: readonly StoredHunch[]): void;
  answered(projectId: string): AnsweredHunch[];
  muted(projectId: string): boolean;
  mute(projectId: string): void;
  unmuteAll(): void;
  /** Apaga perguntas e respostas de todos os projetos, também do espaço livre do arquivo. False: outro programa lia o banco e sobrou texto no disco. */
  clear(): boolean;
}
