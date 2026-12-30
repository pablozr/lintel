import type { PdfTemplate } from '../../../../shared/contracts';
import { InvalidTemplate, logoDataUri, MAX_LOGO_BYTES, MAX_TEMPLATE_BYTES, parseTemplate, TEMPLATE_FILE, TEMPLATE_FOLDER } from '../domain/document-template';
import type { ArtifactsDeps } from '../ports';

/** Null se o projeto não tem modelo. A pasta com link ou grafia errada é erro, não "sem modelo". */
export async function readTemplateSource(deps: ArtifactsDeps, dir: string): Promise<string | null> {
  await deps.files.assertPlainFolder(dir, TEMPLATE_FOLDER);
  const bytes = await deps.files.readBytes(dir, TEMPLATE_FILE, MAX_TEMPLATE_BYTES);
  if (!bytes) return null;
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw new InvalidTemplate(`O ${TEMPLATE_FILE} não está em UTF-8. Salve o arquivo em UTF-8 e tente de novo.`);
  }
}

export async function readLogo(deps: ArtifactsDeps, dir: string, name: string): Promise<string> {
  const bytes = await deps.files.readBytes(dir, `${TEMPLATE_FOLDER}/${name}`, MAX_LOGO_BYTES);
  if (!bytes) throw new InvalidTemplate(`logotipo: o arquivo ${name} não está na pasta ${TEMPLATE_FOLDER}/.`);
  return logoDataUri(bytes);
}

/** O modelo pronto para o PDF, com o logotipo como data URI; undefined se o projeto não tem um. */
export async function readPdfTemplate(deps: ArtifactsDeps, dir: string): Promise<PdfTemplate | undefined> {
  const source = await readTemplateSource(deps, dir);
  if (source === null) return undefined;
  const template = parseTemplate(source);
  return { ...template, logo: template.logo && (await readLogo(deps, dir, template.logo)) };
}
