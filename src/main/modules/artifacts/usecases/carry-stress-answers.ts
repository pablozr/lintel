import type { StressView } from '../../../../shared/contracts';
import { STRESS_FILES } from '../../../../shared/stress';
import { markSent, pendingSituations, resendWarning, settleAnswers, staleQuestions, stressAnswersRequest } from '../domain/stress-answers';
import type { ArtifactsDeps } from '../ports';
import { inTurn } from './in-turn';
import { inspectStressAnswers, loadStressAnswers } from './load-stress-answers';
import { saveStressAnswers } from './save-stress-answers';

/**
 * Registra o que já chegou aos requisitos e monta o pedido único com o resto, ou null se não há
 * o que levar (o que espera confirmação segue na visão). Serve para concluir, para conferir depois da
 * execução e para tentar de novo. `warning`: algo do pedido já foi enviado e não foi reconhecido.
 */
export function carryStressAnswers(
  deps: Pick<ArtifactsDeps, 'files' | 'stages' | 'commits' | 'agentActive'>,
  projectId: string,
): Promise<{ request: string | null; warning: string | null; view: StressView }> {
  return inTurn(projectId, async () => {
    const { dir } = await deps.stages.stage(projectId, 'requisitos');
    const { view, records, requirements } = await inspectStressAnswers(deps, dir);
    if (!records) throw new Error(`O arquivo ${STRESS_FILES.answers} está com erro. Conserte-o antes: o Lintel não grava por cima.`);
    if (!requirements) throw new Error('Falta um requisitos/requisitos.yaml válido.');
    const pending = pendingSituations(view.situations);
    const stale = staleQuestions(view.situations, records, requirements);
    // Com uma pergunta antiga a retirar, a situação ainda não fecha: depois disso o app não a procura mais.
    const arrived = settleAnswers(records, view.situations.filter((s) => !stale.some((q) => q.key === s.key)));
    const next = markSent(arrived, pending, requirements);
    await saveStressAnswers(deps, projectId, dir, next, 'projeto: registra o envio das respostas aos requisitos');
    return {
      request: pending.length || stale.length ? stressAnswersRequest(pending, stale, next, requirements) : null,
      warning: resendWarning(records, pending),
      view: await loadStressAnswers(deps, dir),
    };
  });
}
