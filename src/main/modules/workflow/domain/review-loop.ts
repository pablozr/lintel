import type { StageId } from '../../../../shared/contracts';

/**
 * Avaliador e otimizador (fase 4): depois do autor, o revisor aponta problemas e o autor corrige,
 * por no máximo `rounds` voltas. Tudo a partir de um pedido da pessoa; um pedido novo recomeça a conta.
 */
export interface ReviewLoop {
  author: string;
  reviewer: string;
  rounds: number;
  /** O arquivo que o autor escreve: a revisão só começa se ele mudou. */
  artifact: string;
  /** Onde o revisor escreve o que achou. */
  review: string;
}

export const REVIEW_LOOPS: Partial<Record<StageId, ReviewLoop>> = {
  requisitos: {
    author: 'requisitos',
    reviewer: 'revisor',
    rounds: 2,
    artifact: 'requisitos/requisitos.yaml',
    review: 'requisitos/revisao.md',
  },
};

/**
 * Autor sem revisor: quando a checagem automática acha erro no que o autor escreveu, ela volta a
 * ele com a lista, por no máximo `rounds` vezes (ADR-0012).
 */
export interface FixLoop {
  author: string;
  rounds: number;
  sources: readonly string[];
}

export const FIX_LOOPS: Partial<Record<StageId, readonly FixLoop[]>> = {
  // Ao lado da volta de revisão do autor: esta skill só aponta falas, e o revisor não a lê.
  requisitos: [{ author: 'cobertura', rounds: 1, sources: ['requisitos/cobertura.yaml'] }],
  arquitetura: [
    { author: 'estado-atual', rounds: 2, sources: ['atual/diagrama.mmd', 'atual/resumo.md'] },
    {
      author: 'arquiteto',
      rounds: 2,
      sources: ['arquitetura/diagrama.mmd', 'arquitetura/decisoes.yaml', 'arquitetura/arquitetura.md'],
    },
  ],
  roadmap: [
    { author: 'adr', rounds: 2, sources: ['adr/adrs.yaml'] },
    { author: 'roadmap', rounds: 2, sources: ['roadmap/roadmap.yaml'] },
  ],
};

export function fixLoop(stage: StageId, skill: string): FixLoop | undefined {
  return FIX_LOOPS[stage]?.find((loop) => loop.author === skill);
}

/** Os arquivos que, mudando numa execução da skill, fazem a volta da etapa seguir. */
export function stageSources(stage: StageId, skill: string): readonly string[] {
  const review = REVIEW_LOOPS[stage];
  return fixLoop(stage, skill)?.sources ?? (review ? [review.artifact] : []);
}

export function checkFixRequest(problems: readonly string[]): string {
  return `A checagem automática achou estes erros. Corrija só o que eles apontam, sem mudar o resto:\n${problems.map((p) => `- ${p}`).join('\n')}`;
}

/** O pedido à skill seguinte da etapa: escrever o arquivo dela, ou acertá-lo com o que mudou antes. */
export function nextSkillRequest(author: string, problems: readonly string[]): string {
  if (!problems.length) return `A skill ${author} terminou, e a checagem passou. Escreva agora a sua parte da etapa a partir dela.`;
  return `A skill ${author} mudou os arquivos dela, e a sua parte da etapa ficou para trás. Acerte só o que a checagem aponta:\n${problems.map((p) => `- ${p}`).join('\n')}`;
}

export interface ReviewState {
  /** O autor mudou o arquivo revisado nesta execução. */
  artifactChanged: boolean;
  /** Problemas do revisor somados aos da checagem automática; null se o revisor não escreveu a revisão. */
  findings: number | null;
  /** Execuções do revisor desde a última mensagem da pessoa, contando a que acabou. */
  reviews: number;
}

export type ReviewStep =
  | { kind: 'revisar'; round: number }
  | { kind: 'corrigir'; round: number; findings: number }
  | { kind: 'fim'; message: string };

/** O que vem depois de uma execução que terminou bem, ou null quando ela não faz parte da volta. */
export function nextReviewStep(loop: ReviewLoop, skill: string, state: ReviewState): ReviewStep | null {
  if (skill === loop.author) {
    if (state.reviews >= loop.rounds)
      return { kind: 'fim', message: `Fim das ${loop.rounds} voltas de revisão. O que sobrou fica para você decidir aqui no chat.` };
    return state.artifactChanged ? { kind: 'revisar', round: state.reviews + 1 } : null;
  }
  if (skill !== loop.reviewer || state.reviews === 0) return null;
  if (state.findings === null) return { kind: 'fim', message: `O revisor não escreveu ${loop.review}; a volta parou aqui.` };
  if (state.findings === 0) return { kind: 'fim', message: 'A revisão não achou problemas.' };
  return { kind: 'corrigir', round: state.reviews, findings: state.findings };
}

export function reviewRequest(loop: ReviewLoop, round: number): string {
  return `Revise ${loop.artifact} (volta ${round} de ${loop.rounds}) e escreva o resultado em ${loop.review}.`;
}

export function fixRequest(loop: ReviewLoop, problems: readonly string[]): string {
  const checks = problems.length
    ? `\n\nA checagem automática também achou:\n${problems.map((p) => `- ${p}`).join('\n')}`
    : '';
  return `Corrija ${loop.artifact} conforme os pontos de ${loop.review}.${checks}\n\nO que depender de uma resposta do cliente vira pergunta em aberto; não invente.`;
}
