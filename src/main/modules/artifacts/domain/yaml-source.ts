import { parse } from 'yaml';
import { z } from 'zod';

/** Os campos que os yamls dos agentes repetem, com a mensagem que o agente recebe quando faltam. */
export const text = (what: string) => z.string(`falta ${what}`).trim().min(1, `falta ${what}`);
/** Um texto que será copiado para outro yaml: sai limpo, para a cópia voltar igual. */
export const copiedText = (what: string) => z.string(`falta ${what}`).overwrite(clean).trim().min(1, `falta ${what}`);
export const ids = (what: string) => z.array(z.string(`${what}: cada item é um ID`).trim(), `falta a lista ${what}`);

/** Sem o que o YAML não devolve igual: quebra de linha do Windows, caractere de controle e metade de um emoji. */
export function clean(value: string): string {
  // eslint-disable-next-line no-control-regex
  return value.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').replace(/\p{Surrogate}/gu, '\ufffd');
}

/** Lê um yaml escrito por agente. Cada erro diz o arquivo, o lugar e o que falta. */
export function readYaml<T>(file: string, source: string, schema: z.ZodType<T>): { data: T | null; errors: string[] } {
  let data: unknown;
  try {
    data = parse(source);
  } catch (error) {
    return { data: null, errors: [`O ${file} não é um YAML válido: ${(error as Error).message.split('\n')[0]}`] };
  }
  const result = schema.safeParse(data);
  if (result.success) return { data: result.data, errors: [] };
  return { data: null, errors: result.error.issues.map((i) => `${file}, ${where(data, i.path)}: ${i.message}.`) };
}

/** `decisoes[1] (D-02).fontes`: o caminho no yaml, com o ID ou o número quando o item tem um. */
function where(data: unknown, path: readonly PropertyKey[]): string {
  let value = data;
  let out = '';
  for (const key of path) {
    value = value && typeof value === 'object' ? (value as Record<PropertyKey, unknown>)[key] : undefined;
    if (typeof key === 'number') {
      const item = value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
      const id = item['id'] ?? item['numero'];
      out += `[${key}]${typeof id === 'string' || typeof id === 'number' ? ` (${id})` : ''}`;
    } else out += out ? `.${String(key)}` : String(key);
  }
  return out || 'arquivo';
}
