import { readFile, rename, rm, stat, writeFile } from 'node:fs/promises';

export async function exists(path: string): Promise<boolean> {
  return stat(path).then(
    () => true,
    () => false,
  );
}

/**
 * Um modelo feito nesta máquina a partir do baixado. Grava ao lado e só depois troca o nome: uma queda
 * no meio não deixa um arquivo pela metade.
 */
export async function writeDerived(source: string, target: string, change: (model: Uint8Array) => Uint8Array): Promise<void> {
  if (await exists(target)) return;
  const part = `${target}.part`;
  await writeFile(part, change(await readFile(source)));
  await rename(part, target);
}

/**
 * Apaga os derivados depois de uma falha da placa: se um deles se corrompeu, a próxima preparação o
 * refaz do original. Sem isto, a placa ficaria fora de uso para sempre nesta máquina.
 */
export async function discardDerived(paths: readonly string[]): Promise<void> {
  // Um arquivo ainda preso pelo processo que está saindo fica para a próxima falha.
  await Promise.allSettled(paths.map((path) => rm(path, { force: true })));
}
