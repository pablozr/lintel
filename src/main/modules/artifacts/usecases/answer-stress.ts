import type { StressAnswer, StressView } from '../../../../shared/contracts';
import { STRESS_FILES } from '../../../../shared/stress';
import { replaceAnswer, sameAnswer } from '../domain/stress-answers';
import { clean } from '../domain/yaml-source';
import type { ArtifactsDeps } from '../ports';
import { inTurn } from './in-turn';
import { inspectStressAnswers, loadStressAnswers } from './load-stress-answers';
import { saveStressAnswers } from './save-stress-answers';

/**
 * Grava, troca ou (com `null`) desfaz a resposta de uma situação. `key` e `revision` vêm da tela: o
 * segundo clique de um clique duplo repete a mesma resposta ou chega com um estado velho, e é recusado.
 */
export function answerStress(
  deps: Pick<ArtifactsDeps, 'files' | 'stages' | 'commits' | 'agentActive'>,
  projectId: string,
  { key, revision }: { key: string; revision: string },
  given: StressAnswer | null,
): Promise<StressView> {
  return inTurn(projectId, async () => {
    const { dir } = await deps.stages.stage(projectId, 'requisitos');
    const { view, records, requirements } = await inspectStressAnswers(deps, dir);
    if (!records) throw new Error(`O arquivo ${STRESS_FILES.answers} está com erro. Conserte-o antes: o Lintel não grava por cima.`);
    if (!requirements) throw new Error('Falta um requisitos/requisitos.yaml válido.');
    const answer = given?.kind === 'propria' ? { ...given, text: clean(given.text).trim() } : given;
    const situation = view.situations.find((s) => s.key === key);
    const repeated = sameAnswer(situation?.answer ?? null, answer) && situation?.requirementState !== 'mudou';
    if (!repeated && view.revision !== revision) throw new Error('A prova de estresse mudou desde que esta tela abriu. Confira a situação e responda de novo.');
    if (!repeated && !situation) throw new Error('A situação não está mais na prova de estresse.');
    const next = repeated || !situation ? records : replaceAnswer(records, situation, answer);
    // Repetida, grava o mesmo arquivo: o commit anterior pode ter falhado.
    await saveStressAnswers(deps, projectId, dir, next, 'projeto: responde à prova de estresse');
    return loadStressAnswers(deps, dir);
  });
}
