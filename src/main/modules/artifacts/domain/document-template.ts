import { parse, stringify } from 'yaml';
import { z } from 'zod';
import type { PdfTemplate } from '../../../../shared/contracts';

/** O modelo do PDF mora em `modelo/`, fora do escopo de escrita de todas as etapas. */
export const TEMPLATE_FOLDER = 'modelo';
export const TEMPLATE_FILE = `${TEMPLATE_FOLDER}/documento.yaml`;
/** Os nomes que o app dá ao logotipo que ele copia; só estes ele apaga. */
export const APP_LOGOS = ['logotipo.png', 'logotipo.jpg'];
export const MAX_LOGO_BYTES = 1024 * 1024;
export const MAX_TEMPLATE_BYTES = 64 * 1024;

export class InvalidTemplate extends Error {}

export const emptyTemplate = (): PdfTemplate => ({ company: '', color: '', footer: '', cover: true, logo: null, sections: [] });

const line = (max: number) =>
  z
    .string('escreva um texto')
    .trim()
    .max(max, `use até ${max} caracteres`)
    .regex(/^\P{Cc}*$/u, 'escreva numa linha só');
const title = line(200).min(1, 'falta o título da seção como está no documento');
const yesNo = z.union([z.boolean(), z.enum(['sim', 'não'])], 'use sim ou não').transform((value) => value === true || value === 'sim');
/** Só o nome do arquivo: sem pasta, `..`, letra de unidade nem caractere que o Windows recusa. */
const logoName = z
  .string('escreva o nome do arquivo')
  .regex(/^[^\\/:*?"<>|\p{Cc}]+\.(png|jpe?g)$/iu, 'use só o nome de um arquivo .png ou .jpg que está em modelo/, sem pasta');

function objectError(shape: string) {
  return (issue: { code?: string; keys?: string[] }) => (issue.code === 'unrecognized_keys' ? `o app não conhece: ${issue.keys?.join(', ')}` : shape);
}

const sections = z
  .array(
    z.strictObject({ titulo: title, nome: line(120).optional(), ocultar: yesNo.optional() }, { error: objectError('cada seção tem titulo e, se quiser, nome e ocultar') }),
    'escreva uma lista de seções',
  )
  .max(50, 'use até 50 seções')
  .superRefine((list, ctx) => {
    list.forEach((section, i) => {
      if (list.findIndex((other) => other.titulo === section.titulo) !== i)
        ctx.addIssue({ code: 'custom', path: [i, 'titulo'], message: `a seção "${section.titulo}" aparece duas vezes` });
    });
  });

const schema = z.strictObject(
  {
    empresa: line(80).optional(),
    logotipo: logoName.optional(),
    cor: z.string('use uma cor como #1a5fb4').regex(/^#[0-9a-f]{6}$/i, 'use uma cor como #1a5fb4, entre aspas').optional(),
    capa: yesNo.optional(),
    rodape: line(120).optional(),
    secoes: sections.optional(),
  },
  { error: objectError('escreva os campos como "campo: valor"') },
);

/** Lê o `modelo/documento.yaml`. Qualquer coisa que o app não entenda é erro: nunca cai no padrão. */
export function parseTemplate(source: string): PdfTemplate {
  let data: unknown;
  try {
    data = parse(source.replace(/^\uFEFF/, ''));
  } catch (error) {
    throw new InvalidTemplate(`O ${TEMPLATE_FILE} não é um YAML válido: ${(error as Error).message.split('\n')[0]}`);
  }
  const result = schema.safeParse(data ?? {});
  if (!result.success) {
    const problems = result.error.issues.map((issue) => `${issue.path.map(String).join('.') || 'arquivo'}: ${issue.message}`);
    throw new InvalidTemplate(`O ${TEMPLATE_FILE} tem um erro. ${problems.join('; ')}.`);
  }
  const { empresa, logotipo, cor, capa, rodape, secoes } = result.data;
  return {
    company: empresa ?? '',
    color: cor ?? '',
    footer: rodape ?? '',
    cover: capa ?? true,
    logo: logotipo ?? null,
    sections: (secoes ?? []).map((s) => ({ title: s.titulo, name: s.nome ?? '', hidden: s.ocultar ?? false })),
  };
}

export function templateYaml(template: PdfTemplate): string {
  return stringify({
    ...(template.company.trim() && { empresa: template.company }),
    ...(template.logo && { logotipo: template.logo }),
    ...(template.color && { cor: template.color }),
    ...(!template.cover && { capa: 'não' }),
    ...(template.footer.trim() && { rodape: template.footer }),
    ...(template.sections.length && {
      secoes: template.sections.map((s) => ({ titulo: s.title, ...(s.name.trim() && { nome: s.name }), ...(s.hidden && { ocultar: 'sim' }) })),
    }),
  });
}

/** O tipo pela assinatura dos bytes, não pelo nome. SVG fica de fora: pode carregar conteúdo ativo. */
export function logoType(bytes: Uint8Array): 'png' | 'jpeg' | null {
  const starts = (signature: number[]) => signature.every((byte, i) => bytes[i] === byte);
  if (starts([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'png';
  return starts([0xff, 0xd8, 0xff]) ? 'jpeg' : null;
}

export function logoDataUri(bytes: Uint8Array): string {
  if (bytes.length > MAX_LOGO_BYTES) throw new InvalidTemplate('logotipo: a imagem passa de 1 MB. Use uma menor.');
  const type = logoType(bytes);
  if (!type) throw new InvalidTemplate('logotipo: o arquivo não é uma imagem PNG nem JPEG.');
  return `data:image/${type};base64,${Buffer.from(bytes).toString('base64')}`;
}
