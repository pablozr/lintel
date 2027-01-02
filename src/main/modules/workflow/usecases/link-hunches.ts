import { CONSENT_VERSION } from '../../../../shared/contracts';
import { decisionsVersion } from '../../../../shared/decisions-version';
import { MAX_REQUIREMENTS } from '../domain/hunch';
import { LINK_INSTRUCTIONS, linkPrompt, readLinks } from '../domain/hunch-links';
import { Redactor, REDACTION_NOTE } from '../domain/redaction';
import type { WorkflowDeps } from '../ports';
import { HUNCH_LIMIT_MS } from './ask-hunches';
import { askText } from './ask-text';

type Deps = Pick<WorkflowDeps, 'agents' | 'chat' | 'code' | 'hunches' | 'prefs' | 'projectDir' | 'redaction' | 'workspace'>;

/** Por projeto: a tela espera a ligação que já começou. */
const linking = new Map<string, Promise<void>>();

export function linkingHunches(projectId: string): Promise<void> | undefined {
  return linking.get(projectId);
}

/**
 * Quando a arquitetura termina, pergunta ao provedor qual decisão responde a cada pergunta do palpite
 * (ADR-0054). Só as perguntas saem. Nunca rejeita: sem a ligação, a linha não aparece.
 */
export function linkHunches(deps: Deps, runId: string, projectId: string, limitMs = HUNCH_LIMIT_MS): Promise<void> {
  // O erro do provedor pode trazer trecho do projeto: não vai para o log.
  const before = linking.get(projectId);
  const done = link(deps, runId, projectId, limitMs)
    .catch(() => undefined)
    // Outra execução pode terminar sem mudar as decisões: a tela continua esperando a ligação anterior.
    .then(() => before)
    .finally(() => {
      if (linking.get(projectId) === done) linking.delete(projectId);
    });
  linking.set(projectId, done);
  return done;
}

async function link(deps: Deps, runId: string, projectId: string, limitMs: number): Promise<void> {
  const { store, enabled, readDecisions } = deps.hunches;
  // A revisão automática ainda pode mudar as decisões: espera a última execução da fila.
  const ready = () => {
    if (!enabled() || store.muted(projectId) || deps.chat.activeRun(projectId, 'arquitetura')) return null;
    const asked = store.asked(projectId);
    return asked?.whole ? asked : null;
  };
  const run = deps.chat.getRun(runId);
  if (run?.stage !== 'arquitetura' || !ready()) return;
  if (deps.prefs.consents()[run.provider]?.version !== CONSENT_VERSION) return;

  const yaml = await deps.workspace.readText(deps.projectDir(projectId), 'arquitetura/decisoes.yaml');
  const all = yaml === null ? [] : readDecisions(yaml);
  // A arquitetura antiga não tem a pergunta da decisão (ADR-0052), e sem ela a linha não tem onde aparecer.
  const decisions = all.filter((d) => d.framing);
  const names = await deps.redaction.names(projectId);
  const redactor = names && new Redactor(names, deps.redaction.entries(projectId));

  // Lido de novo: as esperas acima deixam passar os palpites apagados, a opção desligada ou o projeto silenciado.
  const asked = ready();
  if (!asked || !decisions.length) return;
  const questions = asked.questions.map((hunch) => hunch.question);
  const prompt = linkPrompt(questions, decisions);
  const version = decisionsVersion(all);
  if (prompt.length > MAX_REQUIREMENTS || !store.claimLinks(asked.runId, version)) return;
  const answer = await askText(deps, run.provider, 'palpite', {
    instructions: redactor ? `${LINK_INSTRUCTIONS}\n\n${REDACTION_NOTE}` : LINK_INSTRUCTIONS,
    // Como arquivo JSON: no texto pronto, um nome com aspas ou barra está escrito de outro jeito e passaria.
    prompt: redactor ? redactor.maskFile('ligacao.json', prompt) : prompt,
    model: run.model,
    effort: null,
    signal: AbortSignal.timeout(limitMs),
  });
  store.saveLinks(asked.runId, version, readLinks(answer, questions, decisions));
}
