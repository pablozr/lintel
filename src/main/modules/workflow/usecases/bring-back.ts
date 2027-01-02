import { manualEditsCommitMessage } from '../domain/run';
import { isReducedInCopy } from '../domain/redaction';
import { isDependency, isDocument, isInScope, normalizePath, PROVIDER_FOLDERS } from '../domain/write-scope';
import type { BroughtFile, Mask, WorkflowDeps } from '../ports';

/** O que não foi da cópia ao projeto. */
export interface LeftInCopy {
  /** Fora da pasta da etapa: nunca vai. */
  refused: string[];
  /** Resultado da etapa que não pôde ir, já explicado para a pessoa. */
  problems: string[];
  /** O que a pessoa precisa saber, sem a execução falhar. */
  notices: string[];
}

/** Leva ao projeto o que o agente mudou, na cópia em que trabalhou, dentro da pasta da etapa. */
export async function bringBack(
  { workspace, redactedCopy }: Pick<WorkflowDeps, 'workspace' | 'redactedCopy'>,
  { from, projectDir, scope, mask, unmask }: { from: string; projectDir: string; scope: readonly string[]; mask: Mask; unmask(text: string): string },
): Promise<LeftInCopy> {
  // Antes de tudo: o git atravessa uma junção do Windows como se fosse pasta.
  const links = (await redactedCopy.cutLinks(from)).filter((path) => !isDependency(path) && !PROVIDER_FOLDERS.some((folder) => `${path}/`.startsWith(folder)));
  // O que um link cobriu aparece como apagado, mas o agente não o apagou.
  const covered = links.map((path) => `${path}/`.toLowerCase());
  const changed = (await workspace.changedFiles(from)).filter((path) => !covered.some((link) => `${path}/`.toLowerCase().startsWith(link)));
  // A cópia leva o `.gitignore` do projeto: o arquivo novo que ele cobre não aparece entre os mudados.
  const ignored = await workspace.ignoredFiles(from, scope);
  // O que a pessoa editou enquanto o agente trabalhava vira versão antes, para não se perder.
  await workspace.commitAll(projectDir, manualEditsCommitMessage);
  // Fora destes, gravar por cima do que existe apagaria a edição de vez. O Windows não diferencia maiúsculas.
  const versioned = new Set((await workspace.watchedFiles(projectDir, scope)).map((path) => path.toLowerCase()));
  const sameAsSent = await workspace.sameAsCommitted(from, scope);

  const refused: string[] = [];
  const files: BroughtFile[] = [];
  for (const path of [...changed, ...ignored.filter(isDocument)]) {
    const target = normalizePath(unmask(path));
    if (!isInScope(target, scope) || isReducedInCopy(target)) refused.push(target);
    else {
      const unchanged = (now: string | null) => now !== null && sameAsSent(path, mask.content(target, now));
      files.push({ from: `${from}/${path}`, to: target, ...(versioned.has(target.toLowerCase()) ? {} : { unchanged }) });
    }
  }
  // Numa junção que a pessoa pôs numa pasta ignorada, o que está do outro lado nunca teve versão. A que
  // o git não ignora ele versiona como pasta, e continua valendo como uma.
  const loose = files.filter((file) => file.unchanged).map((file) => file.to);
  // O git pode recusar a pergunta justamente porque há um link no caminho: na dúvida, não entrar nele.
  const ignoredThere = new Set(await workspace.coveredByIgnore(projectDir, loose).catch(() => loose));
  for (const file of files) if (ignoredThere.has(file.to)) file.stopAtLink = true;
  const { kept, linked: behindLink } = await redactedCopy.bringBack(projectDir, files, unmask);

  const problems: string[] = [];
  const linked: string[] = [];
  for (const path of links.map(unmask)) (isInScope(path, scope) || isInScope(`${path}/`, scope) ? linked : refused).push(path);
  if (linked.length) problems.push(`O agente criou links ou junções na pasta da etapa. O Lintel não entra neles, e o que eles mostravam não foi para o projeto: ${summary(linked)}`);
  if (kept.length)
    problems.push(
      `Estes arquivos mudaram no projeto durante a execução, ou já existiam sem ir ao agente, e o git não guarda versão deles. Ficou o que estava no projeto, e a versão do agente não entrou: ${summary(kept)}`,
    );
  if (behindLink.length)
    problems.push(
      `Para gravar estes arquivos, seria preciso passar por um link ou uma junção numa pasta que o git ignora. O Lintel não entra neles: ficou o que estava lá, e a versão do agente não entrou: ${summary(behindLink)}`,
    );
  const notices: string[] = [];
  const others = ignored.filter((path) => !isDocument(path)).map((path) => normalizePath(unmask(path)));
  if (others.length) notices.push(`O projeto manda o git ignorar estes arquivos, e eles não são documentos da etapa. Por isso não entraram no projeto: ${summary(others)}`);
  return { refused, problems, notices };
}

function summary(paths: readonly string[]): string {
  const more = paths.length - 10;
  return paths.slice(0, 10).join(', ') + (more > 0 ? ` e mais ${more}` : '');
}
