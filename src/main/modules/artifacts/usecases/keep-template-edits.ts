import { APP_LOGOS, TEMPLATE_FILE, TEMPLATE_FOLDER } from '../domain/document-template';
import type { ArtifactsDeps } from '../ports';

const cannotKeep = (paths: readonly string[]) =>
  new Error(`O git ignora ${paths.join(', ')} (confira o .gitignore). O app não apaga nem grava o que não consegue guardar.`);

/** Recusa antes de mexer: a pasta ignorada faz o `git add` falhar, e o arquivo novo ignorado não vira versão. */
export async function assertNotIgnored(deps: ArtifactsDeps, dir: string, paths: readonly string[]): Promise<void> {
  const tracked = new Set(await deps.commits.tracked(dir, TEMPLATE_FOLDER));
  const ignored = await deps.commits.ignored(dir, [`${TEMPLATE_FOLDER}/`, ...paths.filter((path) => !tracked.has(path))]);
  if (ignored.length) throw cannotKeep(ignored);
}

/** Antes de o app mexer em `modelo/`: o que foi escrito à mão vira versão no git e dá para recuperar. */
export async function keepTemplateEdits(deps: ArtifactsDeps, projectId: string): Promise<{ dir: string; files: string[] }> {
  if (deps.agentActive(projectId)) throw new Error('O agente está trabalhando neste projeto. Espere ele terminar para mudar isto.');
  const { dir } = await deps.stages.stage(projectId, 'requisitos');
  await deps.files.assertPlainFolder(dir, TEMPLATE_FOLDER);
  const files = await deps.files.list(dir, TEMPLATE_FOLDER);
  if (files.length) {
    await assertNotIgnored(deps, dir, []);
    await deps.commits.commit(dir, [TEMPLATE_FOLDER], 'projeto: guarda o modelo do PDF editado à mão');
  }
  // O que o app pode apagar ou sobrescrever precisa estar no git, para dar para recuperar. No Windows,
  // `Documento.yaml` é o mesmo arquivo que `documento.yaml`, então a caixa não conta.
  const tracked = new Set((await deps.commits.tracked(dir, TEMPLATE_FOLDER)).map((path) => path.toLowerCase()));
  const owned = new Set([TEMPLATE_FILE, ...APP_LOGOS.map((name) => `${TEMPLATE_FOLDER}/${name}`)]);
  const lost = files
    .map((name) => `${TEMPLATE_FOLDER}/${name}`)
    .filter((path) => owned.has(path.toLowerCase()) && !tracked.has(path.toLowerCase()));
  if (lost.length) throw cannotKeep(lost);
  return { dir, files };
}
