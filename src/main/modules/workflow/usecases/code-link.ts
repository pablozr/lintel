import {
  CONSENT_VERSION,
  PROVIDERS,
  type CodeLinkView,
  type CurrentStateView,
  type ProviderId,
} from '../../../../shared/contracts';
import { CURRENT_STATE_FILES } from '../../../../shared/current-state';
import { parseDiagram } from '../../../../shared/diagram';
import { stageInfo } from '../../../../shared/stage-paths';
import { groupExclusions } from '../domain/code-summary';
import { checkCurrentState, codeBlockReason } from '../domain/current-state';
import { diagramChanges } from '../domain/diagram-changes';
import type { CodeLink, WorkflowDeps } from '../ports';

/** A ligação do projeto com um repositório e o portão do estado atual (ADR-0049). */
export async function getCodeLink(deps: WorkflowDeps, projectId: string): Promise<CodeLinkView> {
  const link = deps.code.links.get(projectId);
  const view: CodeLinkView = { path: link?.path ?? null, problem: null, files: [], excluded: [], providers: providers(link) };
  if (!link) return view;
  try {
    const code = await deps.code.source.read(link.path);
    view.files = code.files.map((f) => f.path);
    view.excluded = groupExclusions(code.excluded);
  } catch (error) {
    view.problem = message(error);
  }
  return view;
}

export async function linkCode(deps: WorkflowDeps, projectId: string): Promise<CodeLinkView> {
  const chosen = await deps.code.chooseFolder();
  if (chosen) {
    const path = await deps.code.source.root(chosen);
    if (await deps.code.source.overlaps(path, [deps.projectDir(projectId), ...deps.code.privateDirs()]))
      throw new Error('O repositório precisa ficar separado da pasta do projeto e da pasta de dados do Lintel: nem igual, nem dentro, nem em volta.');
    // Outro repositório começa sem nenhum aceite.
    const current = deps.code.links.get(projectId);
    deps.code.links.set(projectId, current?.path === path ? current : { path, consents: {} });
  }
  return getCodeLink(deps, projectId);
}

export function unlinkCode(deps: WorkflowDeps, projectId: string): Promise<CodeLinkView> {
  deps.code.links.set(projectId, null);
  return getCodeLink(deps, projectId);
}

export function acceptCodeConsent(deps: WorkflowDeps, projectId: string, provider: ProviderId): Promise<CodeLinkView> {
  const link = deps.code.links.get(projectId);
  const blocked = codeBlockReason(provider);
  if (!link || blocked) return Promise.reject(new Error(blocked ?? 'Ligue o projeto a um repositório antes de aceitar o aviso.'));
  const consents = { ...link.consents, [provider]: { acceptedAt: deps.clock.now(), version: CONSENT_VERSION } };
  deps.code.links.set(projectId, { ...link, consents });
  return getCodeLink(deps, projectId);
}

export async function getCurrentState(deps: WorkflowDeps, projectId: string): Promise<CurrentStateView> {
  const link = deps.code.links.get(projectId);
  const view: CurrentStateView = {
    linked: !!link,
    generated: false,
    diagram: null,
    summary: null,
    problems: [],
    approval: null,
    changes: null,
  };
  if (!link) return view;

  const dir = deps.projectDir(projectId);
  const [diagram, summary, proposed] = await Promise.all(
    [CURRENT_STATE_FILES.diagram, CURRENT_STATE_FILES.summary, `${stageInfo('arquitetura').folder}/diagrama.mmd`].map((path) =>
      deps.workspace.readText(dir, path),
    ),
  );
  view.approval = await deps.code.approvals.get(dir);
  view.generated = diagram != null || summary != null;
  if (!view.generated) return view;

  view.summary = summary!;
  const current = diagram == null ? null : parseDiagram(diagram);
  view.diagram = current?.diagram.nodes.length ? current.diagram : null;
  try {
    const { files } = await deps.code.source.read(link.path);
    view.problems = checkCurrentState(diagram!, summary!, files.map((f) => f.path));
  } catch (error) {
    view.problems = [message(error)];
  }
  const next = proposed == null ? null : parseDiagram(proposed);
  if (current && next && !current.errors.length && !next.errors.length) view.changes = diagramChanges(current.diagram, next.diagram);
  return view;
}

export async function approveState(deps: WorkflowDeps, projectId: string, by: string): Promise<CurrentStateView> {
  if (deps.chat.activeRun(projectId, 'arquitetura')) throw new Error('O agente está escrevendo nesta etapa. Espere ele terminar para aprovar.');
  const state = await getCurrentState(deps, projectId);
  if (!state.linked) throw new Error('Este projeto não está ligado a um repositório.');
  if (!state.generated) throw new Error('O estado atual ainda não foi gerado.');
  if (state.problems.length) throw new Error(`Não dá para aprovar ainda, confira: ${state.problems.join(' ')}`);
  await deps.code.approvals.approve(deps.projectDir(projectId), by);
  return getCurrentState(deps, projectId);
}

function providers(link: CodeLink | null): CodeLinkView['providers'] {
  return PROVIDERS.map(({ id, label }) => ({
    id,
    label,
    blocked: codeBlockReason(id),
    accepted: link?.consents[id]?.version === CONSENT_VERSION,
  }));
}

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));
