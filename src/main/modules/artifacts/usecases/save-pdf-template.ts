import type { PdfTemplate } from '../../../../shared/contracts';
import { APP_LOGOS, InvalidTemplate, logoDataUri, logoType, parseTemplate, TEMPLATE_FILE, TEMPLATE_FOLDER, templateYaml } from '../domain/document-template';
import type { ArtifactsDeps } from '../ports';
import { assertNotIgnored, keepTemplateEdits } from './keep-template-edits';
import { readLogo, readTemplateSource } from './read-pdf-template';

/** Grava o modelo do PDF e faz um commit só de `modelo/`: nenhuma etapa ganha versão (ADR-0041). */
export async function savePdfTemplate(deps: ArtifactsDeps, projectId: string, template: PdfTemplate, newLogo: string | null): Promise<void> {
  const { dir, files } = await keepTemplateEdits(deps, projectId);
  const current = await readTemplateSource(deps, dir);
  // Um yaml que o app não entende (chave desconhecida, erro) não é sobrescrito.
  if (current !== null) parseTemplate(current);

  let logo = template.logo;
  let bytes: Buffer | null = null;
  if (newLogo !== null) {
    bytes = Buffer.from(newLogo.slice(newLogo.indexOf(',') + 1), 'base64');
    logoDataUri(bytes);
    logo = logoType(bytes) === 'png' ? 'logotipo.png' : 'logotipo.jpg';
  }
  const yaml = templateYaml({ ...template, logo });
  // O que a tela mandou passa pelo mesmo validador do arquivo escrito à mão.
  const checked = parseTemplate(yaml);
  if (checked.logo && !bytes) {
    if (!files.includes(checked.logo)) throw new InvalidTemplate(`logotipo: o arquivo ${checked.logo} não está na pasta ${TEMPLATE_FOLDER}/.`);
    await readLogo(deps, dir, checked.logo);
  }

  await assertNotIgnored(deps, dir, [TEMPLATE_FILE, ...(bytes ? [`${TEMPLATE_FOLDER}/${checked.logo}`] : [])]);
  if (bytes) await deps.files.writeBytes(dir, `${TEMPLATE_FOLDER}/${checked.logo}`, bytes);
  await deps.files.writeBytes(dir, TEMPLATE_FILE, new TextEncoder().encode(yaml));
  // O logotipo antigo sai por último: se algo falhar antes, o yaml nunca cita um arquivo que sumiu.
  for (const name of APP_LOGOS) if (name !== checked.logo && files.includes(name)) await deps.files.remove(dir, `${TEMPLATE_FOLDER}/${name}`);
  await deps.commits.commit(dir, [TEMPLATE_FOLDER], 'projeto: atualiza o modelo do PDF');
}
