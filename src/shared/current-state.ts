/** O estado atual de um projeto que já tem código (ADR-0049). Não é uma etapa: fica fora de STAGES. */
export const CURRENT_STATE_FOLDER = 'atual';

export const CURRENT_STATE_FILES = {
  diagram: 'atual/diagrama.mmd',
  summary: 'atual/resumo.md',
} as const;

export const CURRENT_STATE_SKILL = 'estado-atual';
