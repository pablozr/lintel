import type { IssueExportResult } from '../../../../shared/contracts';
import { savedWithoutCommit } from '../../../platform/errors';
import { GITHUB_FILE, issueBody, issueChange } from '../domain/issue-export';
import type { ArtifactsDeps } from '../ports';
import { inspectIssues, repositoryFile } from './plan-issue-export';

/** Projetos com um envio em curso. */
const sending = new Set<string>();

/**
 * Um envio por vez em cada projeto: a tela libera o botão ao trocar de projeto e voltar, e dois envios
 * juntos leriam a mesma lista e criariam cada issue duas vezes.
 */
export async function exportIssues(deps: ArtifactsDeps, projectId: string, repository: string, version: number): Promise<IssueExportResult> {
  if (sending.has(projectId)) throw new Error('As issues deste projeto já estão sendo enviadas. Espere um pouco e veja a lista de novo.');
  sending.add(projectId);
  try {
    return await sendIssues(deps, projectId, repository, version);
  } finally {
    sending.delete(projectId);
  }
}

/**
 * Cria e atualiza as issues da versão que a pessoa viu na lista (ADR-0038). Uma por vez, na ordem das
 * dependências. Se cair no meio, o que foi criado tem o marcador, e exportar de novo continua dali.
 */
async function sendIssues(deps: ArtifactsDeps, projectId: string, repository: string, version: number): Promise<IssueExportResult> {
  const { dir, plan, target, version: current } = await inspectIssues(deps, projectId, repository);
  if (current !== version) throw new Error('O roadmap teve outra versão aprovada depois desta lista. Confira a lista de novo.');

  const config = repositoryFile(target.name);
  if ((await deps.files.read(dir, GITHUB_FILE)) !== config) await deps.files.write(dir, GITHUB_FILE, config);
  // Mesmo sem mudança no disco: o commit anterior pode ter falhado. Sem nada a gravar, não cria commit.
  await deps.commits.commit(dir, [GITHUB_FILE], 'projeto: escolhe o repositório das issues').catch((error: unknown) => {
    throw savedWithoutCommit(error, 'Nenhuma issue foi enviada: envie de novo para registrar e continuar.');
  });

  const urls = new Map(plan.urls);
  const result: IssueExportResult = { created: 0, updated: 0, url: `${target.url}/issues` };
  for (const { draft, current: issue, action } of plan.issues) {
    try {
      if (!issue) {
        const link = (key: string) => urls.get(key) ?? [];
        const url = await deps.issues.create(target.name, {
          title: draft.title,
          body: issueBody(projectId, draft),
          parent: draft.parent === null ? null : (urls.get(draft.parent) ?? null),
          blockedBy: draft.blockedBy.flatMap(link),
        });
        urls.set(draft.key, url);
        result.created++;
      } else if (action === 'atualizar') {
        const change = issueChange(projectId, draft, issue, urls);
        if (!change.body && !change.parent && !change.block.length && !change.unblock.length) continue;
        await deps.issues.update(issue.url, change);
        result.updated++;
      }
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      throw new Error(`Parou em ${draft.key}, com ${result.created} criadas e ${result.updated} atualizadas. Exportar de novo continua dali. ${reason}`, { cause: error });
    }
  }
  return result;
}
