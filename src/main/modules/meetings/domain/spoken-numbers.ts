import type { Word } from './span';

const UNITS = numbered(1, 'um dois três quatro cinco seis sete oito nove');
const TEENS = numbered(10, 'dez onze doze treze quatorze quinze dezesseis dezessete dezoito dezenove');
const TENS = numbered(20, 'vinte trinta quarenta cinquenta sessenta setenta oitenta noventa', 10);
const HUNDREDS = numbered(100, 'cento duzentos trezentos quatrocentos quinhentos seiscentos setecentos oitocentos novecentos', 100);
for (const [spelling, value] of [['uma', 1], ['duas', 2]] as const) UNITS.set(spelling, value);
TEENS.set('catorze', 14);
for (const [spelling, value] of [...HUNDREDS]) if (spelling !== 'cento') HUNDREDS.set(spelling.replace(/os$/, 'as'), value);

const SCALES = new Set(['mil', 'milhão', 'milhões', 'bilhão', 'bilhões', 'trilhão', 'trilhões']);
const CONNECTORS = new Set(['e', 'a', 'ou']);
/** Até dez, por extenso: é o costume na escrita, e "um" costuma ser artigo. */
const LARGEST_IN_WORDS = 10;

function numbered(first: number, words: string, step = 1): Map<string, number> {
  return new Map(words.split(' ').map((word, i) => [word, first + i * step]));
}

/** Um número lido a partir de uma posição, com quantas palavras ele ocupa. */
interface SpokenNumber {
  value: number;
  length: number;
}

/**
 * Troca por algarismos os números ditos por extenso: "dois mil e vinte e cinco" vira "2025" e "trinta
 * por cento", "30%". O modelo da placa escreve tudo por extenso (ADR-0039), e numa ata o número precisa
 * ser fácil de achar e de conferir. Na dúvida, as palavras ficam como foram ditas.
 */
export function writeNumbersAsDigits(words: readonly Word[]): Word[] {
  const spoken = words.map(({ text }) => text.trim().toLowerCase());
  const written: Word[] = [];
  let i = 0;
  while (i < words.length) {
    const digits = followsSmallNumber(written) ? null : digitsAt(spoken, i);
    if (!digits) {
      // Um número que não virou algarismo sai inteiro, para não converter só o fim dele.
      const skipped = Math.max(1, readNumber(spoken, i)?.length ?? 1);
      written.push(...words.slice(i, i + skipped));
      i += skipped;
      continue;
    }
    const first = words[i]!;
    const last = words[i + digits.length - 1]!;
    const space = /^\s*/.exec(first.text)![0];
    written.push({ startMs: first.startMs, endMs: last.endMs, text: `${space}${digits.text}${punctuationAfter(last.text)}` });
    i += digits.length;
  }
  return written;
}

function digitsAt(spoken: readonly string[], at: number): { text: string; length: number } | null {
  const number = readNumber(spoken, at);
  if (!number) return null;
  let { length } = number;
  let text = format(number, spoken, at);
  const decimals = readDecimals(spoken, at + length);
  if (decimals) {
    text += `,${decimals.text}`;
    length += decimals.length;
  }
  if (continues(spoken, at + length) && spoken[at + length] === 'por' && bare(spoken[at + length + 1]) === 'cento') {
    return { text: `${text}%`, length: length + 2 };
  }
  if (!decimals && number.value <= LARGEST_IN_WORDS) return null;
  // "Vinte cinco", sem o "e", tanto pode ser 25 quanto 20 e 5.
  const next = continues(spoken, at + length) ? bare(spoken[at + length]) : '';
  if (UNITS.has(next)) return null;
  return { text, length };
}

/** "Oito e trinta" ou "de quatro a doze": um número pequeno antes faz o segundo ficar por extenso também. */
function followsSmallNumber(written: readonly Word[]): boolean {
  const [number = '', connector = ''] = written.slice(-2).map(({ text }) => text.trim().toLowerCase());
  return CONNECTORS.has(connector) && (UNITS.has(number) || number === 'dez');
}

/** Até 999.999. Milhão e bilhão ficam por extenso depois dos algarismos, como se escreve: "30 milhões". */
function readNumber(spoken: readonly string[], at: number): SpokenNumber | null {
  const head = readBelowThousand(spoken, at);
  const thousandAt = at + (head?.length ?? 0);
  const hasThousand = bare(spoken[thousandAt]) === 'mil' && (!head || continues(spoken, thousandAt));
  if (!hasThousand) return head;
  const thousands = (head?.value ?? 1) * 1000;
  const afterThousand = thousandAt + 1;
  const rest = readRest(spoken, afterThousand);
  if (rest) return { value: thousands + rest.value, length: afterThousand + rest.length - at };
  // Redondo, o "mil" fica: "20 mil". Sem número antes, "mil" sozinho não é convertido.
  return head;
}

/** O que vem depois do "mil": "e vinte e cinco" ou "seiscentos e cinquenta". */
function readRest(spoken: readonly string[], at: number): SpokenNumber | null {
  if (!continues(spoken, at)) return null;
  const and = spoken[at] === 'e' ? 1 : 0;
  const rest = readBelowThousand(spoken, at + and);
  if (!rest) return null;
  const next = continues(spoken, at + and + rest.length) ? bare(spoken[at + and + rest.length]) : '';
  // "Dois mil e trezentos mil" não é um número só.
  if (SCALES.has(next)) return null;
  // Sem o "e", só a centena continua o número: em "dois mil vinte" pode haver dois.
  if (!and && rest.value < 100) return null;
  return { value: rest.value, length: rest.length + and };
}

function readBelowThousand(spoken: readonly string[], at: number): SpokenNumber | null {
  const word = bare(spoken[at]);
  if (word === 'cem') return { value: 100, length: 1 };
  const small = UNITS.get(word) ?? TEENS.get(word);
  if (small !== undefined) return { value: small, length: 1 };
  const ten = TENS.get(word);
  const base = ten ?? HUNDREDS.get(word);
  if (base === undefined) return null;
  // "Por cento" é porcentagem, não número.
  if (word === 'cento' && spoken[at - 1] === 'por') return null;
  if (!continues(spoken, at + 1) || spoken[at + 1] !== 'e') return { value: base, length: 1 };
  const next = bare(spoken[at + 2]);
  const rest = ten === undefined ? readBelowHundred(spoken, at + 2) : UNITS.has(next) ? { value: UNITS.get(next)!, length: 1 } : null;
  return rest ? { value: base + rest.value, length: rest.length + 2 } : { value: base, length: 1 };
}

function readBelowHundred(spoken: readonly string[], at: number): SpokenNumber | null {
  return HUNDREDS.has(bare(spoken[at])) || bare(spoken[at]) === 'cem' ? null : readBelowThousand(spoken, at);
}

/** "Vírgula cinco" ou "vírgula zero cinco" depois de um número. */
function readDecimals(spoken: readonly string[], at: number): { text: string; length: number } | null {
  if (!continues(spoken, at) || spoken[at] !== 'vírgula') return null;
  let zeros = 0;
  while (spoken[at + 1 + zeros] === 'zero') zeros++;
  const digits = readBelowHundred(spoken, at + 1 + zeros);
  return digits && { text: '0'.repeat(zeros) + String(digits.value), length: 1 + zeros + digits.length };
}

/** O ponto separa os milhares, menos nos anos: "12.651", mas "2025". */
function format({ value, length }: SpokenNumber, spoken: readonly string[], at: number): string {
  const isMoney = /^rea(l|is)\b/.test(spoken[at + length] ?? '');
  const isYear = value >= 1800 && value < 2100 && !isMoney;
  return isYear ? String(value) : String(value).replace(/(\d)(?=\d{3}$)/, '$1.');
}

/** Se a palavra nesta posição segue a anterior sem pontuação: numa pausa, o número acaba. */
function continues(spoken: readonly string[], at: number): boolean {
  return at < spoken.length && punctuationAfter(spoken[at - 1] ?? '') === '';
}

function bare(word: string | undefined): string {
  return (word ?? '').replace(/[^\p{L}\p{N}]+$/u, '');
}

function punctuationAfter(word: string): string {
  return /[^\p{L}\p{N}]*$/u.exec(word)![0];
}
