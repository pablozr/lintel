/** O que as seções da aba Pendências precisam saber do documento dos requisitos. */
export interface RequirementsShown {
  /** `projeto/etapa aberta`: outra chave nunca herda. */
  readonly key: string;
  /** Muda quando os arquivos da etapa podem ter mudado. */
  readonly versions: unknown;
}

/**
 * A aba existe onde o documento dos requisitos está na tela. Na etapa Requisitos ela fica enquanto a
 * pessoa ouve um trecho ou consulta outra etapa: as seções guardam marcações e erros.
 */
export function requirementsShown(
  state: { key: string; viewed: string; shown: string; loaded: boolean; hasDocument: boolean; versions: unknown },
  previous: RequirementsShown | null,
): RequirementsShown | null {
  const kept = previous?.key === state.key ? previous : null;
  if (state.shown !== 'requisitos') return state.viewed === 'requisitos' ? kept : null;
  if (state.hasDocument) return { key: state.key, versions: state.versions };
  return state.loaded ? null : kept;
}
