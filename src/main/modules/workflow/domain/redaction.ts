import { createHash } from 'node:crypto';

/**
 * Troca CPF, telefone, e-mail e os nomes escolhidos por marcadores antes de o texto ir ao provedor,
 * e desfaz a troca na volta (ADR-0033). O marcador não tem colchete nem aspas para valer em YAML e em
 * nome de arquivo. Desfazer devolve o texto exato: cada grafia diferente tem o próprio marcador.
 */

/** Um marcador e o texto que ele esconde. `entity` junta as grafias da mesma pessoa ou do mesmo número. */
export interface RedactionEntry {
  marker: string;
  entity: string;
  value: string;
}

type Kind = 'PESSOA_OCULTA' | 'CPF_OCULTO' | 'TELEFONE_OCULTO' | 'EMAIL_OCULTO';

interface Span {
  start: number;
  end: number;
  kind: Kind;
  entity: string;
}

/** Vai no pedido quando a sessão começa. */
export const REDACTION_NOTE = [
  'Neste projeto, dados pessoais foram trocados por marcadores como PESSOA_OCULTA_1, CPF_OCULTO_1, TELEFONE_OCULTO_1 e EMAIL_OCULTO_1.',
  'O mesmo número é sempre a mesma pessoa ou o mesmo dado; a letra no fim (PESSOA_OCULTA_1B) é outra forma de escrever, como só o primeiro nome.',
  'Escreva os marcadores exatamente como estão, sem traduzir, abreviar nem adivinhar o que escondem: o app põe os dados de volta no documento.',
].join(' ');

/** Sobe quando a detecção muda: a sessão antiga do provedor pode ter visto o que agora é escondido. */
const RULES_VERSION = 3;

/** Identifica a configuração. Uma sessão do provedor só é retomada com a mesma com que começou. */
export function redactionFingerprint(names: readonly string[]): string {
  const sorted = [...new Set(names.map(fold))].sort();
  return createHash('sha256').update(JSON.stringify([RULES_VERSION, sorted])).digest('hex').slice(0, 12);
}

const SEP = '[ .\\-\\u00a0]';
/** Não começa nem termina no meio de um número maior, de uma data ou de um código. A vírgula é com `isDecimal`. */
const BEFORE = '(?<![\\p{L}\\p{N}]|\\d[-.:])';
const AFTER = '(?![\\p{L}\\p{N}]|[-.:]\\d)';

// Sem domínio válido, consuma o candidato inteiro. Testar cada sufixo de um
// identificador longo repetiria a mesma busca pelo domínio.
// O que vem colado no fim vai junto: em "ana@x.com1", o 1 viraria parte do número do marcador.
const EMAIL_CANDIDATE = /[\p{L}\p{N}._%+-]+((?:@(?:[\p{L}\p{N}-]+\.)+\p{L}{2,}[\p{L}\p{N}]*)+)?/gu;
/** Como a transcrição escreve um e-mail ditado: "ana ponto souza arroba empresa ponto com ponto br". */
const SPOKEN_EMAIL =
  /(?<![\p{L}\p{N}])(?:[\p{L}\p{N}_-]+(?:\s+ponto\s+|\.))*[\p{L}\p{N}_-]+\s+arroba\s+[\p{L}\p{N}-]+(?:(?:\s+ponto\s+|\s?\.\s?)[\p{L}\p{N}-]+)+/giu;
const CPF = new RegExp(`${BEFORE}\\d{3}${SEP}?\\d{3}${SEP}?\\d{3}${SEP}{0,3}\\d{2}${AFTER}`, 'gu');
const PHONE_WITH_AREA = new RegExp(
  `${BEFORE}(?:\\+?55${SEP}{0,2})?\\(?0?[1-9][1-9]\\)?${SEP}{0,3}(?:9${SEP}?)?[2-9]\\d{3}${SEP}{0,3}\\d{4}${AFTER}`,
  'gu',
);
const PHONE = new RegExp(`${BEFORE}(?:9${SEP}?[2-9]\\d{3}|[2-5]\\d{3})${SEP}?\\d{4}${AFTER}`, 'gu');

// A letra do marcador é latina: em "PESSOA_OCULTA_1B은", a partícula coreana é do texto.
const MARKER = /(PESSOA|CPF|TELEFONE|EMAIL)(?:\\?_|-)(OCULT[AO])(?:\\?_|-)(\d+)([a-z]*)/giu;

/** Partes do nome que não identificam ninguém. */
const PARTICLES = new Set(['das', 'dos', 'von', 'van', 'del']);

/** Escritas sem espaço entre palavras (ou com partícula colada, no coreano) e sem maiúscula. O `ー` do japonês não tem escrita própria no Unicode. */
const UNSPACED = /[\p{Script=Hangul}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ーｰ]/u;

/** Separam as partes de um nome: o ponto japonês, o de meia largura, os dois usados em chinês e o de lista, digitado no lugar deles. */
const MIDDLE_DOTS = '・･·‧•';
const DOT_AT_END = new RegExp(`[${MIDDLE_DOTS}]$`);
const NAME_SEPARATORS = new RegExp(`[\\s_${MIDDLE_DOTS}-]+`, 'g');
/** Um separador na mesma linha. Quem usa aceita vários seguidos, porque `fold` também junta todos. */
const SEPARATOR = `(?:[^\\S\\r\\n]|[_${MIDDLE_DOTS}-])`;

export class Redactor {
  /** entidade + grafia → marcador. */
  private readonly markers = new Map<string, string>();
  private readonly values = new Map<string, string>();
  private readonly spellings = new Map<string, number>();
  private readonly numbers = new Map<string, number>();
  private readonly counters = new Map<Kind, number>();
  private readonly known: RedactionEntry[] = [];
  private readonly people: PeopleMatcher;

  /** `entries` são os marcadores das execuções anteriores: a numeração não muda no meio de uma conversa. */
  constructor(names: readonly string[], entries: readonly RedactionEntry[] = []) {
    this.people = new PeopleMatcher(names);
    for (const entry of entries) this.restore(entry);
    // O marcador sem letra fica com o nome como a pessoa escreveu na lista.
    for (const name of names) this.markerFor('PESSOA_OCULTA', fold(name), name);
  }

  get entries(): readonly RedactionEntry[] {
    return this.known;
  }

  mask(text: string): string {
    let result = '';
    let at = 0;
    for (const span of this.spans(text)) {
      result += text.slice(at, span.start) + this.markerFor(span.kind, span.entity, text.slice(span.start, span.end));
      at = span.end;
    }
    return result + text.slice(at);
  }

  /**
   * O conteúdo de um arquivo. Em JSON, só os textos mudam: um número solto trocado quebraria o arquivo.
   * A transcrição vai sem a lista de palavras, onde um telefone aparece partido em pedaços; as correções,
   * sem o texto original, onde um nome aparece escrito errado e fora da lista.
   */
  maskFile(path: string, content: string): string {
    if (!path.toLowerCase().endsWith('.json')) return this.mask(content);
    const reduced = isReducedInCopy(path);
    let data: unknown;
    try {
      data = JSON.parse(content);
    } catch {
      // Sem abrir o arquivo, não dá para tirar dele o que não pode ir.
      return reduced ? `${JSON.stringify({ erro: 'Este arquivo está estragado e não entrou na cópia.' })}\n` : this.mask(content);
    }
    const walk = (value: unknown): unknown => {
      if (typeof value === 'string') return this.mask(value);
      if (Array.isArray(value)) return value.map(walk);
      if (!value || typeof value !== 'object') return value;
      const fields = Object.entries(value).filter(([key]) => !(reduced && (key === 'palavras' || key === 'textoOriginal')));
      return Object.fromEntries(fields.map(([key, field]) => [this.mask(key), walk(field)]));
    };
    return `${JSON.stringify(walk(data), null, 2)}\n`;
  }

  /** Marcador que o app não conhece (inventado pelo modelo) fica como está. */
  unmask(text: string): string {
    return text.replace(MARKER, (whole, kind: string, tail: string, number: string, letters: string) => {
      const base = `${kind}_${tail}_${number}`.toUpperCase();
      const exact = this.values.get(base + letters.toUpperCase());
      if (exact !== undefined) return exact;
      const value = this.values.get(base);
      return value === undefined ? whole : value + letters;
    });
  }

  private spans(text: string): Span[] {
    const spans: Span[] = [];
    const add = (start: number, value: string, kind: Kind, entity: string) => {
      const end = start + value.length;
      const [first, ...others] = spans.filter((s) => start <= s.end && end >= s.start);
      if (!first) spans.push({ start, end, kind, entity });
      else if (kind === 'PESSOA_OCULTA' || first.kind === 'EMAIL_OCULTO') {
        // O trecho já achado cresce: descartar o novo deixaria à mostra o que sobra dele, e marcadores colados não têm volta.
        first.start = Math.min(start, first.start, ...others.map((s) => s.start));
        first.end = Math.max(end, first.end, ...others.map((s) => s.end));
        for (const other of others) spans.splice(spans.indexOf(other), 1);
      }
    };
    // Cada forma de e-mail tem seu próprio separador obrigatório.
    if (text.includes('@')) {
      for (const { 0: value, 1: domain, index } of text.matchAll(EMAIL_CANDIDATE)) {
        if (domain) add(index, value, 'EMAIL_OCULTO', emailKey(value));
      }
    }
    if (/arroba/iu.test(text)) {
      for (const { 0: value, index } of text.matchAll(SPOKEN_EMAIL)) add(index, value, 'EMAIL_OCULTO', emailKey(value));
    }
    for (const { 0: value, index } of text.matchAll(CPF)) {
      if (isDecimal(text, index, value)) continue;
      const digits = onlyDigits(value);
      // Onze dígitos seguidos podem ser um celular com DDD: o dígito verificador desempata.
      const mobile = value === digits && isMobileWithArea(digits) && !isCpf(digits);
      if (!mobile) add(index, value, 'CPF_OCULTO', digits);
    }
    for (const pattern of [PHONE_WITH_AREA, PHONE])
      for (const { 0: value, index } of text.matchAll(pattern))
        if (looksLikePhone(value) && !isDecimal(text, index, value)) add(index, value, 'TELEFONE_OCULTO', phoneKey(value));
    for (const { start, value, entity } of this.people.find(text)) add(start, value, 'PESSOA_OCULTA', entity);
    return spans.sort((a, b) => a.start - b.start);
  }

  private markerFor(kind: Kind, entity: string, value: string): string {
    const existing = this.markers.get(spellingKey(kind, entity, value));
    if (existing) return existing;
    const id = `${kind}:${entity}`;
    const number = this.numbers.get(id) ?? (this.counters.get(kind) ?? 0) + 1;
    const marker = `${kind}_${number}${letterFor(this.spellings.get(id) ?? 0)}`;
    this.restore({ marker, entity, value });
    return marker;
  }

  private restore(entry: RedactionEntry): void {
    const match = /^(.+)_(\d+)[A-Z]*$/.exec(entry.marker);
    if (!match) return;
    const kind = match[1] as Kind;
    const number = Number(match[2]);
    const id = `${kind}:${entry.entity}`;
    this.known.push(entry);
    this.markers.set(spellingKey(kind, entry.entity, entry.value), entry.marker);
    this.values.set(entry.marker, entry.value);
    this.numbers.set(id, number);
    this.spellings.set(id, (this.spellings.get(id) ?? 0) + 1);
    this.counters.set(kind, Math.max(this.counters.get(kind) ?? 0, number));
  }
}

/** Desfaz os marcadores de um texto que chega em pedaços, segurando o fim que pode ser um marcador partido. */
export class UnmaskStream {
  private held = '';

  constructor(private readonly redactor: Redactor) {}

  push(chunk: string): string {
    // O trecho guardado já foi examinado e não contém separador.
    let cut = chunk.length;
    while (cut > 0 && /[\p{L}\p{N}_\\-]/u.test(chunk[cut - 1]!)) cut--;
    if (cut === 0) {
      this.held += chunk;
      return '';
    }
    const ready = this.held + chunk.slice(0, cut);
    this.held = chunk.slice(cut);
    return this.redactor.unmask(ready);
  }

  flush(): string {
    const rest = this.redactor.unmask(this.held);
    this.held = '';
    return rest;
  }
}

/** A cópia deste arquivo vai sem parte do conteúdo: o que o agente mudar nela não pode voltar ao projeto. */
export function isReducedInCopy(path: string): boolean {
  return /(^|\/)(transcricao|correcoes)\.json$/i.test(path);
}

/** Acha os nomes da lista: por palavra inteira, sem diferenciar maiúsculas nem acentos. */
class PeopleMatcher {
  /** Pela grafia de `compact`: "山田太郎" e "山田 太郎" são a mesma. */
  private readonly forms = new Map<string, { entity: string; whole: boolean }>();
  /** Uma busca para os nomes inteiros e outra para as partes: uma parte longa recusada por estar em minúscula não pode encobrir um nome da lista. */
  private readonly patterns: RegExp[];

  constructor(names: readonly string[]) {
    for (const name of names) {
      const form = fold(name);
      if (form && !this.forms.has(compact(form))) this.forms.set(compact(form), { entity: form, whole: true });
    }
    // "Ana Souza" também esconde "Ana" e "Souza". Parte de duas pessoas da lista não diz qual delas é.
    const owners = new Map<string, Set<string>>();
    for (const name of names) {
      const parts = fold(name).split(' ');
      if (parts.length < 2) continue;
      // O trecho com ponto também vale inteiro: "Li・Bo Wang" esconde "Li・Bo", porque "Li" e "Bo" sozinhos são curtos demais.
      const written = name.split(/[\s_-]+/);
      const words = new Set([...parts, ...written.map((part) => compact(fold(part)))]);
      const { entity } = this.forms.get(compact(fold(name)))!;
      for (const word of words)
        if (word.length > (UNSPACED.test(word) ? 1 : 2) && !PARTICLES.has(word)) owners.set(word, (owners.get(word) ?? new Set()).add(entity));
      // "Li" sozinho é curto demais, mas "Li·", com o ponto como está na lista, só pode ser o nome.
      for (const part of written) {
        const word = foldLetters(part);
        if (DOT_AT_END.test(word) && word.length > 2 && !owners.has(compact(fold(part)))) owners.set(word, (owners.get(word) ?? new Set()).add(entity));
      }
    }
    for (const [word, people] of owners)
      if (!this.forms.has(word)) this.forms.set(word, { entity: people.size === 1 ? [...people][0]! : word, whole: false });
    const formsOf = (whole: boolean) => [...this.forms].filter(([, form]) => form.whole === whole).map(([form]) => form);
    this.patterns = [formsOf(true), formsOf(false)].flatMap((forms) => anyFormPattern(forms) ?? []);
  }

  find(text: string): { start: number; value: string; entity: string }[] {
    const folded = foldInPlace(text);
    // Do mesmo começo, o trecho mais longo diz de quem é o nome.
    return this.patterns
      .flatMap((pattern) => this.findWith(pattern, text, folded))
      .sort((a, b) => a.start - b.start || b.value.length - a.value.length);
  }

  private findWith(pattern: RegExp, text: string, folded: string): { start: number; value: string; entity: string }[] {
    const found = [];
    pattern.lastIndex = 0;
    for (let hit = pattern.exec(folded); hit; hit = pattern.exec(folded)) {
      const { 0: match, index, groups } = hit;
      // Um nome pode começar dentro de outro: em "João · Pedro Sá", "Pedro Sá" vem depois de "João Pedro". Anda uma letra inteira, que pode ocupar duas posições.
      pattern.lastIndex = index + (folded.codePointAt(index)! > 0xffff ? 2 : 1);
      const form = this.forms.get(compact(fold(groups?.['name'] ?? match))) ?? this.forms.get(foldLetters(match));
      const value = text.slice(index, index + match.length);
      // Só a parte do nome em maiúscula: "Dias" é sobrenome, "dois dias" não é.
      if (form && (form.whole || /^\p{Lu}/u.test(value) || UNSPACED.test(value))) found.push({ start: index, value, entity: form.entity });
    }
    return found;
  }
}

/** As grafias mais longas vêm primeiro: no mesmo ponto do texto, vale a primeira que casar. */
function anyFormPattern(forms: string[]): RegExp | null {
  const anyOf = (list: string[]) => `(?:${list.map(formPattern).join('|')})`;
  const sorted = forms.sort((a, b) => b.length - a.length);
  const unspaced = sorted.filter((form) => UNSPACED.test(form));
  const spaced = sorted.filter((form) => !UNSPACED.test(form));
  const patterns: string[] = [];
  // Primeiro: "Kim 민준" inteiro antes de só "Kim". Letra latina ou número colado vai junto, para não se misturar ao marcador.
  if (unspaced.length) patterns.push(`(?<name>${anyOf(unspaced)})[\\p{Script=Latin}\\p{N}\\p{M}]*`);
  if (spaced.length) patterns.push(`(?<![\\p{L}\\p{N}])${anyOf(spaced)}(?![\\p{L}\\p{N}])`);
  return patterns.length ? new RegExp(patterns.join('|'), 'gu') : null;
}

/** Cada letra aceita acento separado, e a sílaba coreana, também escrita em pedaços. Entre letras de `UNSPACED`, o separador é opcional. */
function formPattern(form: string): string {
  return [...form]
    .map((c, i, all) => {
      if (c === ' ') return `${SEPARATOR}+`;
      const pieces = c.normalize('NFD');
      const space = i > 0 && UNSPACED.test(c) && UNSPACED.test(all[i - 1]!) ? `${SEPARATOR}*` : '';
      return `${space}${pieces === c ? escape(c) : `(?:${c}|${pieces})`}\\p{M}*`;
    })
    .join('');
}

/** Tira o acento e junta de novo o resto: no coreano, a decomposição parte a sílaba em letras. */
const withoutMarks = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').normalize('NFC');

/** Sem acento e em minúscula, com o mesmo comprimento: a posição vale no texto original. */
function foldInPlace(text: string): string {
  return text.replace(/[^\0-\x7f]/g, (c) => {
    const base = withoutMarks(c).toLowerCase();
    return base.length === 1 ? base : c;
  }).toLowerCase();
}

const foldLetters = (text: string) => withoutMarks(text).toLowerCase();

function fold(text: string): string {
  return foldLetters(text).replace(NAME_SEPARATORS, ' ').trim();
}

/** Tira o espaço entre letras das escritas que não o usam. */
function compact(form: string): string {
  return form.replace(/(.) (?=(.))/gu, (pair, before: string, after: string) => (UNSPACED.test(before) && UNSPACED.test(after) ? before : pair));
}

const spellingKey = (kind: Kind, entity: string, value: string) => `${kind}\0${entity}\0${value}`;
const onlyDigits = (text: string) => text.replace(/\D/g, '');
const escape = (c: string) => c.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');

/** A primeira grafia não leva letra; as seguintes, B, C… Z, BA. */
function letterFor(index: number): string {
  if (!index) return '';
  let letters = '';
  for (let n = index; n > 0; n = Math.floor(n / 26)) letters = String.fromCharCode(65 + (n % 26)) + letters;
  return letters;
}

function emailKey(value: string): string {
  return value.toLowerCase().replace(/\s+arroba\s+/g, '@').replace(/\s+ponto\s+/g, '.').replace(/\s/g, '');
}

function phoneKey(value: string): string {
  const digits = onlyDigits(value);
  return (digits.length > 11 ? digits.replace(/^55/, '') : digits).replace(/^0/, '');
}

/** Tira o que tem a forma de um telefone sem DDD e é outra coisa: anos, valores redondos e datas. */
function looksLikePhone(value: string): boolean {
  const digits = onlyDigits(value);
  const [first, second] = [digits.slice(-8, -4), digits.slice(-4)];
  // O 9 colado ou depois do DDD é de celular: "92019-2020" não é um par de anos; "fase 9 2019-2020" e "25-9-2019 2020" têm um.
  const date = /^\d\d([-.])9\1/.test(value);
  if (/^9\d{4}\D?\d{4}$/.test(value) || (!date && isMobileWithArea(phoneKey(value)))) return true;
  if (/^(19|20)\d\d$/.test(first) && /^(19|20)\d\d$/.test(second)) return false;
  if (digits.length > 8) return true;
  if (first.endsWith('00') && second.endsWith('00')) return false;
  return !/^20\d\d(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])$/.test(digits);
}

/**
 * A vírgula separa colunas de um CSV e também os centavos e as casas decimais. Na dúvida, esconde (a troca é
 * desfeita na volta). Só ficam `R$ 33334444,50` e as casas depois de `0,` ou `1.234,` no meio de uma frase,
 * que não formam CPF nem celular com DDD. Dinheiro não tem oito casas: depois de `R$ 1.234,` é outra coluna.
 */
function isDecimal(text: string, start: number, value: string): boolean {
  if (/\D/.test(value)) return false;
  const line = text.slice(Math.max(0, start - 200), start).replace(/^[^]*[\r\n\ufeff]/, '');
  const after = text.slice(start + value.length, start + value.length + 5);
  if (/R\$\s?$/.test(line) && /^,\d{1,2}(?!\d|,\d)/.test(after)) return true;
  if (isMobileWithArea(phoneKey(value)) || (value.length === 11 && isCpf(value))) return false;
  const integer = /(?<![\d.,])(?:0|\d{1,3}(?:\.\d{3})+),$/.exec(line);
  if (!integer || /^,(?! )/.test(after)) return false;
  const head = line.slice(0, integer.index);
  const startsColumn = /(?:^|,|\p{Sc})[\s"'(+-]*$/u.test(head);
  const isCsv = /,[^\s\d]/.test(head);
  return !startsColumn && !isCsv;
}

const isMobileWithArea = (digits: string) => /^[1-9][1-9]9\d{8}$/.test(digits);

function isCpf(digits: string): boolean {
  const check = (length: number) => {
    let sum = 0;
    for (let i = 0; i < length; i++) sum += Number(digits[i]) * (length + 1 - i);
    return ((sum * 10) % 11) % 10 === Number(digits[length]);
  };
  return check(9) && check(10);
}
