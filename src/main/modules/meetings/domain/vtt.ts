/**
 * A leitura do VTT que o Teams, o Zoom e o Meet exportam (https://www.w3.org/TR/webvtt1/). O arquivo é
 * de fora: tudo aqui é linear no tamanho dele, e o que não dá para ler recusa o arquivo inteiro.
 */
import type { Speaker, Transcript, TranscriptSegment } from './transcript';

/** Uma reunião de um dia inteiro fica bem abaixo disto. */
export const MAX_VTT_BYTES = 5 * 1024 * 1024;

export interface VttLine {
  startMs: number;
  endMs: number;
  /** Quem falou, quando o arquivo diz. */
  name: string | null;
  text: string;
}

const NOT_VTT = 'Este arquivo não é um VTT. Exporte a legenda em VTT no Teams, no Zoom ou no Meet e escolha o arquivo de novo.';

export function vttTooLarge(): Error {
  return new Error(`O arquivo passa de ${MAX_VTT_BYTES / 1024 / 1024} MB, grande demais para uma transcrição. Confira se é o VTT da reunião.`);
}

function decode(bytes: Uint8Array): string {
  if (bytes.length > MAX_VTT_BYTES) throw vttTooLarge();
  if (bytes.length === 0) throw new Error('O arquivo está vazio. Exporte a transcrição de novo.');
  const [a, b] = bytes;
  const encoding = a === 0xff && b === 0xfe ? 'utf-16le' : a === 0xfe && b === 0xff ? 'utf-16be' : 'utf-8';
  let text: string;
  try {
    text = new TextDecoder(encoding, { fatal: true }).decode(bytes);
  } catch {
    if (!/^(\xef\xbb\xbf)?WEBVTT/.test(String.fromCharCode(...bytes.subarray(0, 9)))) throw new Error(NOT_VTT);
    throw new Error('O arquivo não está em UTF-8. Abra num editor de texto, salve como UTF-8 e escolha de novo.');
  }
  if (text.includes('\0') || !/^WEBVTT(?:[ \t\r\n]|$)/.test(text)) throw new Error(NOT_VTT);
  return text;
}

/** O Teams também aparece documentado sem os zeros: `0:0:5.32`. */
const TIMESTAMP = /^(?:(\d{1,4}):)?([0-5]?\d):([0-5]?\d)\.(\d{1,3})$/;

function milliseconds(text: string): number | null {
  const match = TIMESTAMP.exec(text);
  if (!match) return null;
  const [, h, m, s, ms] = match;
  return (Number(h ?? 0) * 3600 + Number(m) * 60 + Number(s)) * 1000 + Number(ms!.padEnd(3, '0'));
}

/** `início --> fim ajustes`. Os ajustes de posição não interessam. */
function timing(line: string, number: number): { startMs: number; endMs: number } {
  const arrow = line.indexOf('-->');
  const startMs = milliseconds(line.slice(0, arrow).trim());
  const endMs = milliseconds(line.slice(arrow + 3).trim().split(/[ \t]/, 1)[0]!);
  if (startMs === null || endMs === null)
    throw new Error(`Tempo inválido na linha ${number} do arquivo. Exporte a transcrição de novo.`);
  if (endMs < startMs)
    throw new Error(`Na linha ${number} do arquivo, a fala termina antes de começar. Corrija o tempo ou exporte de novo.`);
  return { startMs, endMs };
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', lrm: '', rlm: '' };

function unescape(text: string): string {
  return text.replace(/&(#[xX][0-9a-fA-F]{1,6}|#\d{1,7}|[a-z]{2,8});/g, (whole, code: string) => {
    if (code[0] !== '#') return Object.hasOwn(ENTITIES, code) ? ENTITIES[code]! : whole;
    const point = code[1] === 'x' || code[1] === 'X' ? Number.parseInt(code.slice(2), 16) : Number(code.slice(1));
    return point >= 32 && point <= 0x10ffff ? String.fromCodePoint(point) : whole;
  });
}

const clean = (text: string) => unescape(text).replace(/\s+/g, ' ').trim();

/** `<v Nome>`, `<v.classe Nome>` e `</v>` ficam no resultado do `split`; o nome é a captura. */
const VOICE = /<(?:v(?:\.[^\s<>]*)?(?:[ \t\n]([^<>]*))?|\/v)>/;
/** Outras marcas (`<c>`, `<i>`, o tempo no meio da fala). `2 < 3` sem escape não é marca. */
const TAG = /<\/?[a-z0-9][^<>]*>/gi;

/** O texto de uma fala, um pedaço por voz. */
function voices(payload: string): { name: string | null; text: string }[] {
  const parts = payload.split(VOICE);
  const spoken = [];
  // Com um grupo de captura, o `split` intercala: texto, nome, texto, nome, texto.
  for (let i = 0; i < parts.length; i += 2) {
    const text = clean(parts[i]!.replace(TAG, ''));
    const name = i === 0 ? null : clean(parts[i - 1] ?? '').slice(0, 80);
    if (text) spoken.push({ name: name || null, text });
  }
  return spoken;
}

const PARTICLES = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'del', 'della', 'di', 'la', 'le', 'van', 'von', 'y']);
/** Começos de frase que têm cara de nome. */
const NOT_NAMES = new Set([
  'acao', 'agora', 'atencao', 'aviso', 'decisao', 'entao', 'exemplo', 'http', 'https', 'importante', 'link', 'nota', 'obs',
  'observacao', 'ok', 'pendencia', 'pergunta', 'prazo', 'resposta', 'resumo', 'tipo', 'note', 'warning', 'example', 'question', 'answer',
]);

function looksLikeName(label: string): boolean {
  if (label.length > 60 || /[?!;:"]/.test(label)) return false;
  // "(Convidado)" ou "(Empresa X)" depois do nome.
  const words = label.replace(/ ?\([^()]*\)$/, '').split(' ');
  if (words.length > 7 || !/^\p{Lu}/u.test(words[0]!)) return false;
  if (NOT_NAMES.has(label.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase())) return false;
  return words.every(
    (word, i) =>
      (i > 0 && (/^[\p{Lu}\d|–-]/u.test(word) || (PARTICLES.has(word) && i < words.length - 1))) ||
      // Sem ponto final, a não ser em abreviação curta como "Dr." e "J.".
      (i === 0 && (!word.endsWith('.') || word.length <= 4)),
  );
}

/** `Nome: texto`, como o Zoom escreve. */
function labeled(text: string): { name: string; text: string } | null {
  const colon = text.indexOf(': ');
  if (colon < 1) return null;
  const name = text.slice(0, colon).trim();
  return looksLikeName(name) ? { name, text: text.slice(colon + 2).trim() } : null;
}

export function parseVtt(bytes: Uint8Array): VttLine[] {
  const lines = decode(bytes).split(/\r\n|\r|\n/);
  const cues: { startMs: number; endMs: number; payload: string }[] = [];
  let i = 0;
  // O cabeçalho vai até a primeira linha vazia (ou o primeiro tempo).
  while (i < lines.length && lines[i] !== '' && !lines[i]!.includes('-->')) i++;
  while (i < lines.length) {
    const line = lines[i]!;
    if (/^(NOTE|STYLE|REGION)([ \t]|$)/.test(line) && !/^[ \t]*\d[\d:.]*[ \t]*-->/.test(lines[i + 1] ?? '')) {
      while (i < lines.length && lines[i] !== '') i++;
      continue;
    }
    if (!line.includes('-->')) {
      i++;
      continue;
    }
    const time = timing(line, i + 1);
    const text = [];
    for (i++; i < lines.length && lines[i] !== '' && !lines[i]!.includes('-->'); i++) text.push(lines[i]);
    cues.push({ ...time, payload: text.join('\n') });
  }

  const spoken = cues.flatMap(({ startMs, endMs, payload }) => voices(payload).map((v) => ({ startMs, endMs, ...v })));
  if (!spoken.length) throw new Error('O arquivo não tem nenhuma fala. Confira se é o VTT da reunião inteira.');
  if (cues.some((cue) => VOICE.test(cue.payload))) return spoken;
  // Sem a tag de voz, "Nome:" só vale quando a maioria das falas começa assim: uma frase solta com
  // dois-pontos no meio de um arquivo sem nomes continua sendo texto.
  const names = spoken.map((line) => labeled(line.text));
  if (names.filter(Boolean).length * 2 <= spoken.length) return spoken;
  return spoken.flatMap((line, k) => {
    const found = names[k];
    if (!found) return [line];
    return found.text ? [{ ...line, ...found }] : [];
  });
}

/** Falas seguidas da mesma pessoa viram uma só até aqui, como as da transcrição do app. */
const MERGE_GAP_MS = 1_000;
const MERGE_MAX_MS = 30_000;

/**
 * A transcrição do app a partir das falas do arquivo. Cada nome vira um falante que dá para renomear
 * (`sistema:N`); sem nome, é "Outros". O VTT não traz o tempo de cada palavra, e nenhum é inventado.
 */
export function vttTranscript(lines: readonly VttLine[]): Transcript {
  const speakers = new Map<string, Speaker>();
  const segments: TranscriptSegment[] = [];
  // O fim de frase se vê na última fala anexada: procurar no texto já unido seria quadrático.
  let sentenceEnded = false;
  for (const line of [...lines].sort((a, b) => a.startMs - b.startMs)) {
    let speaker = 'outros' as Speaker;
    if (line.name) {
      speaker = speakers.get(line.name) ?? (`sistema:${speakers.size}` as Speaker);
      speakers.set(line.name, speaker);
    }
    const last = segments.at(-1);
    if (
      last &&
      last.speaker === speaker &&
      line.startMs - last.endMs <= MERGE_GAP_MS &&
      Math.max(line.endMs, last.endMs) - last.startMs <= MERGE_MAX_MS &&
      !sentenceEnded
    ) {
      last.text += ` ${line.text}`;
      last.endMs = Math.max(line.endMs, last.endMs);
    } else segments.push({ startMs: line.startMs, endMs: line.endMs, speaker, track: 'sistema', text: line.text, words: [] });
    sentenceEnded = /[.?!…]["”']?$/.test(line.text);
  }
  // A correção de uma fala a encontra pela trilha e pelo intervalo (ADR-0034): dois iguais se confundiriam.
  // O mapa diz qual fim tentar depois de um já usado, e é encurtado a cada busca: milhares de falas no
  // mesmo intervalo não viram uma busca quadrática.
  const next = new Map<string, number>();
  for (const segment of segments) {
    const tried = [];
    let end = segment.endMs;
    for (let after = next.get(`${segment.startMs}-${end}`); after !== undefined; after = next.get(`${segment.startMs}-${end}`)) {
      tried.push(end);
      end = after;
    }
    for (const used of [...tried, end]) next.set(`${segment.startMs}-${used}`, end + 1);
    segment.endMs = end;
  }
  const names = Object.fromEntries([...speakers].map(([name, id]) => [id, name]));
  return { model: 'importada', segments, names };
}
