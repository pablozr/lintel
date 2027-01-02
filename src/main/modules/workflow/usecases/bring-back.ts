import { manualEditsCommitMessage } from '../domain/run';
import { isReducedInCopy } from '../domain/redaction';
import { isDocument, isInScope, normalizePath } from '../domain/write-scope';
import type { Mask, WorkflowDeps } from '../ports';

/** O que não foi da cópia ao projeto. */
export interface LeftInCopy {
  /** Fora da pasta da etapa: nunca vai. */
  refused: string[];
  /** Resultado da etapa que não pôde ir, já explicado para a pessoa. */
  problems: string[];
}

/** Leva ao projeto o que o agente mudou, na cópia em que trabalhou, dentro da pasta da etapa. */
export async function bringBack(
  { workspace, redactedCopy }: Pick<WorkflowDeps, 'workspace' | 'redactedCopy'>,
  { from, projectDir, scope, mask, unmask }: { from: string; projectDir: string; scope: readonly string[]; mask: Mask; unmask(text: string): string },
): Promise<LeftInCopy> {
  const changed = await workspace.changedFiles(from);
  // A cópia leva o `.gitignore` do projeto: o arquivo novo que ele cobre não aparece entre os mudados.
  const ignored = await workspace.ignoredFiles(from, scope);
  // O que a pessoa editou enquanto o agente trabalhava vira versão antes, para não se perder.
  await workspace.commitAll(projectDir, manualEditsCommitMessage);
  // Estes não viram versão: gravar por cima apagaria a edição de vez. O Windows não diferencia maiúsculas.
  const unversioned = new Set((await workspace.ignoredFiles(projectDir, scope)).map((path) => path.toLowerCase()));

  const refused: string[] = [];
  const kept: string[] = [];
  const files: { from: string; to: string }[] = [];
  for (const path of [...changed, ...ignored.filter(isDocument)]) {
    const target = normalizePath(unmask(path));
    if (!isInScope(target, scope) || isReducedInCopy(target)) refused.push(target);
    else if (unversioned.has(target.toLowerCase()) && !(await untouched(path, target))) kept.push(target);
    else files.push({ from: `${from}/${path}`, to: `${projectDir}/${target}` });
  }
  await redactedCopy.bringBack(files, unmask);

  const problems: string[] = [];
  if (kept.length)
    problems.push(
      `Estes arquivos mudaram no projeto durante a execução, ou já existiam sem ir ao agente, e o git não guarda versão deles. Ficou o que estava no projeto, e a versão do agente não entrou: ${summary(kept)}`,
    );
  const others = ignored.filter((path) => !isDocument(path)).map((path) => normalizePath(unmask(path)));
  if (others.length) problems.push(`O projeto manda o git ignorar estes arquivos, e eles não são documentos da etapa. Por isso não entraram no projeto: ${summary(others)}`);
  return { refused, problems };

  /** O arquivo do projeto ainda é o que foi para a cópia? */
  async function untouched(path: string, target: string): Promise<boolean> {
    const [before, now] = await Promise.all([workspace.committedText(from, path), workspace.readText(projectDir, target)]);
    return before !== null && now !== null && sameLines(before, mask.content(target, now));
  }
}

/** O git pode trocar a quebra de linha ao guardar. */
function sameLines(a: string, b: string): boolean {
  return a.replaceAll('\r\n', '\n') === b.replaceAll('\r\n', '\n');
}

function summary(paths: readonly string[]): string {
  const more = paths.length - 10;
  return paths.slice(0, 10).join(', ') + (more > 0 ? ` e mais ${more}` : '');
}
