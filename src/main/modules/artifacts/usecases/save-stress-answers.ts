import { STRESS_FILES } from '../../../../shared/stress';
import { MAX_SOURCE, stressAnswersYaml, type StressRecord } from '../domain/stress-answers';
import type { ArtifactsDeps } from '../ports';

/** Grava as respostas num commit só delas. Com o agente trabalhando, recusa: a mudança seria desfeita como se fosse dele (ADR-0020). */
export async function saveStressAnswers(
  deps: Pick<ArtifactsDeps, 'files' | 'commits' | 'agentActive'>,
  projectId: string,
  dir: string,
  records: readonly StressRecord[],
  message: string,
): Promise<void> {
  const text = stressAnswersYaml(records);
  if (text.length > MAX_SOURCE) throw new Error(`A mudança não cabe no ${STRESS_FILES.answers}, que chegou ao limite de 1 MB. Nada foi gravado. Desfaça uma resposta ou escreva menos.`);
  const saved = await deps.files.read(dir, STRESS_FILES.answers);
  if (saved === null && !records.length) return;
  // Conferido logo antes de gravar, sem espera no meio.
  if (deps.agentActive(projectId)) {
    if (saved === text) return;
    throw new Error('O agente está trabalhando neste projeto. Espere ele terminar para responder.');
  }
  if (saved !== text) await deps.files.write(dir, STRESS_FILES.answers, text);
  // Mesmo sem mudança no disco: o commit anterior pode ter falhado. Sem nada a gravar, não cria commit.
  await deps.commits.commit(dir, [STRESS_FILES.answers], message);
}
