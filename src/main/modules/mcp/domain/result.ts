/** Um erro cujo texto pode ir para o agente: fixo, sem nome, caminho nem conteúdo de projeto. */
export class AccessError extends Error {}

export const NOT_SHARED = 'Projeto não encontrado ou não liberado para outros agentes. Chame listar_projetos para ver os liberados.';
export const UNREADABLE = 'Não foi possível ler este projeto. Abra o Lintel e confira.';

export const DEFAULT_LIMIT = 10;
export const MAX_LIMIT = 30;
export const MAX_QUERY = 200;
/** Cada texto, cada lista dentro de um resultado e a resposta inteira têm um teto. */
export const MAX_TEXT = 600;
export const MAX_ITEMS = 10;
export const MAX_RESPONSE = 40_000;

export interface Found<T> {
  projeto: { id: string; nome: string };
  /** Quantos casaram, mesmo que só parte venha em `resultados`. */
  total: number;
  resultados: T[];
  /** Algum resultado ficou de fora ou algum texto foi encurtado (termina em "…"). */
  cortado: boolean;
  avisos: string[];
}

export type Mask = (text: string) => string;

/** Passa todo texto de um resultado por `change`. As chaves são do app e ficam. */
export function mapTexts<T>(value: T, change: Mask): T {
  if (typeof value === 'string') return change(value) as T;
  if (Array.isArray(value)) return value.map((item: unknown) => mapTexts(item, change)) as T;
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).map(([key, field]) => [key, mapTexts(field, change)])) as T;
}

/** Os primeiros resultados dentro dos tetos. Recebe tudo já mascarado: cortar antes partiria um nome ao meio. */
export function limitResults<T>(all: readonly T[], limit = DEFAULT_LIMIT): Pick<Found<T>, 'total' | 'resultados' | 'cortado'> {
  let cut = false;
  const shorten = <V>(value: V): V => {
    if (typeof value === 'string') {
      if (value.length <= MAX_TEXT) return value;
      cut = true;
      return `${value.slice(0, MAX_TEXT)}…` as V;
    }
    if (Array.isArray(value)) {
      if (value.length > MAX_ITEMS) cut = true;
      return value.slice(0, MAX_ITEMS).map(shorten) as V;
    }
    if (!value || typeof value !== 'object') return value;
    return Object.fromEntries(Object.entries(value).map(([key, field]) => [key, shorten(field)])) as V;
  };
  const results: T[] = [];
  let size = 0;
  for (const item of all.slice(0, Math.min(limit, MAX_LIMIT))) {
    const short = shorten(item);
    size += JSON.stringify(short).length;
    if (size > MAX_RESPONSE && results.length) break;
    results.push(short);
  }
  return { total: all.length, resultados: results, cortado: cut || results.length < all.length };
}
