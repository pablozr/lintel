/** O que as seções da aba Pendências precisam saber do documento dos requisitos. */
export interface RequirementsShown {
  /** `projeto/etapa aberta`: outra chave nunca herda. */
  readonly key: string;
  /** Muda quando os arquivos da etapa podem ter mudado. */
  readonly versions: unknown;
}

/** A aba existe na etapa Requisitos, com o documento dela na tela. */
export function requirementsShown(
  state: { key: string; viewed: string; loaded: boolean; hasDocument: boolean; versions: unknown },
  previous: RequirementsShown | null,
): RequirementsShown | null {
  const kept = previous?.key === state.key ? previous : null;
  if (state.viewed !== 'requisitos') return null;
  if (state.hasDocument) return { key: state.key, versions: state.versions };
  return state.loaded ? null : kept;
}
