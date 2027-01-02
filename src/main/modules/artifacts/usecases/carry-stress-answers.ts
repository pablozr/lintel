import type { StressView } from '../../../../shared/contracts';
import { STRESS_FILES } from '../../../../shared/stress';
import { pendingSituations, settleAnswers, stressAnswersRequest } from '../domain/stress-answers';
import type { ArtifactsDeps } from '../ports';
import { inTurn } from './in-turn';
import { inspectStressAnswers, loadStressAnswers } from './load-stress-answers';
import { saveStressAnswers } from './save-stress-answers';

/**
 * Registra o que já chegou aos requisitos e monta o pedido único com o resto, ou null se não há
 * o que levar (o que espera confirmação segue na visão). Serve para concluir, para conferir depois da execução e para tentar de novo.
 */
export function carryStressAnswers(
  deps: Pick<ArtifactsDeps, 'files' | 'stages' | 'commits' | 'agentActive'>,
  projectId: string,
): Promise<{ request: string | null; view: StressView }> {
  return inTurn(projectId, async () => {
    const { dir } = await deps.stages.stage(projectId, 'requisitos');
    const { view, records, requirements } = await inspectStressAnswers(deps, dir);
    if (!records) throw new Error(`O arquivo ${STRESS_FILES.answers} está com erro. Conserte-o antes: o Lintel não grava por cima.`);
    if (!requirements) throw new Error('Falta um requisitos/requisitos.yaml válido.');
    await saveStressAnswers(deps, projectId, dir, settleAnswers(records, view.situations), 'projeto: registra as respostas que chegaram aos requisitos');
    const pending = pendingSituations(view.situations);
    return { request: pending.length ? stressAnswersRequest(pending) : null, view: await loadStressAnswers(deps, dir) };
  });
}
