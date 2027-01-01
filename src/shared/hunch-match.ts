import type { AnsweredHunch, ArchitectureDecision } from './contracts';

type Decision = Pick<ArchitectureDecision, 'id' | 'title' | 'framing' | 'alternatives'>;

/** Palavras que aparecem em qualquer pergunta: não dizem do que ela trata. */
const COMMON = new Set(
  'como onde quem qual quais quando que para pela pelo pelas pelos com uma uns dos das nos nas por entre sobre cada sistema aplicacao servidor servico dados usar usa fica ficam guardar guardado guardada guardados guardadas vai seu sua ele ela mais dentro proprio deve devem pode podem ser esta estao sao sera tem vao mesmo mesma sai saem chega chegam forma maneira caminho lugar momento'
    .split(' '),
);
/** "Quando usar a fila?" e "Quando não usar a fila?" são perguntas opostas. */
const NEGATION = /\b(nao|nunca|jamais|nem|nenhum|nenhuma|exceto|deix\w+ de)\b/;

/** Lugar, caminho, origem, pessoa e tempo, pelo começo da pergunta. */
const KINDS = [/^(onde|aonde|em (que|qual) lugar)\b/, /^por (onde|(que|qual) caminho)\b/, /^de onde\b/, /^quem\b/, /^(quando|em (que|qual) momento)\b/];

/** Medidos nas arquiteturas dos evals (ADR-0054). A pergunta pesa à parte: opções como "Banco próprio" servem a muitos assuntos. */
const MIN_SCORE = 0.45;
const MIN_QUESTION = 0.6;
/** A pergunta curta que só toca um pedaço da decisão fala de outra coisa. */
const MIN_COVERED = 1 / 3;
const MIN_LEAD = 0.15;

/**
 * Qual palpite fala de qual decisão: as palavras em comum, pesando mais as raras entre as decisões.
 * Na dúvida não liga, porque um palpite ao lado da decisão errada confunde mais que a falta dele.
 */
export function matchHunches(hunches: readonly AnsweredHunch[], decisions: readonly Decision[]): Map<string, AnsweredHunch> {
  const texts = decisions.map(textOf);
  const weight = (word: string) => Math.log((1 + texts.length) / (0.5 + texts.filter((text) => text.has(word)).length));
  const sum = (found: string[]) => found.reduce((total, word) => total + weight(word), 0);
  const share = (asked: ReadonlySet<string>, text: ReadonlySet<string>) => (asked.size ? sum([...asked].filter((word) => text.has(word))) / sum([...asked]) : 0);
  const found = new Map<string, AnsweredHunch>();
  const disputed = new Set<string>();
  for (const hunch of hunches) {
    const asked = words([hunch.question, ...hunch.options].join(' '));
    const question = words(hunch.question);
    const [first, second] = decisions
      .map((decision, i) => ({ decision, score: share(asked, texts[i]!) }))
      .sort((a, b) => b.score - a.score);
    // Sem a pergunta da decisão (arquitetura antiga), o título já é a escolha: não há com que comparar.
    if (!first?.decision.framing || first.score < MIN_SCORE || first.score - (second?.score ?? 0) < MIN_LEAD) continue;
    const decided = first.decision.framing.question;
    const subject = words(decided);
    const about = words(`${decided} ${first.decision.title}`);
    const shared = [...question].filter((word) => subject.has(word));
    // As mesmas palavras em outra ordem trocam os papéis: "a loja avisa o estoque" e "o estoque avisa a loja".
    const sameOrder = [...subject].filter((word) => question.has(word)).every((word, i) => word === shared[i]);
    if (!shared.length || !sameOrder || differentKind(hunch.question, decided)) continue;
    if (share(question, subject) < MIN_QUESTION || share(subject, question) < MIN_COVERED) continue;
    // Uma palavra a mais já muda o assunto, e achá-la só numa opção não basta: "o app do supervisor" não é "o app do vendedor".
    if ([...question].some((word) => !about.has(word))) continue;
    const { id } = first.decision;
    if (decisions.filter((decision) => decision.id === id).length > 1) continue;
    if (found.has(id) && found.get(id)!.answer !== hunch.answer) disputed.add(id);
    found.set(id, hunch);
  }
  for (const id of disputed) found.delete(id);
  return found;
}

function textOf({ title, framing, alternatives }: Decision): Set<string> {
  const options = [...(framing?.options ?? []), ...alternatives].map((o) => o.option);
  return words([framing?.question ?? '', title, ...options].join(' '));
}

function words(text: string): Set<string> {
  // Siglas e números curtos também distinguem: "S3", "IA" e "conta B". "Sem desconto" vira uma palavra só, diferente de "desconto".
  const short = (text.match(/(?<![\p{L}\p{N}])(?:\p{Lu}{2}|(?<=\p{Ll} )\p{Lu}|\p{N}\p{L}?|\p{L}\p{N}|\p{N}{2})(?![\p{L}\p{N}])/gu) ?? []).map(plain);
  const long = plain(text).replace(/\bapp\b/g, 'aplicativo').match(/(?:\bsem )?[\p{L}\p{N}]{3,}/gu) ?? [];
  return new Set([...long.filter((word) => !COMMON.has(word)).map(stem), ...short]);
}

/** Uma nega e a outra não, ou "Onde ficam as respostas?" e "Por onde as respostas voltam?". "Como" e "qual" servem a qualquer uma. */
function differentKind(a: string, b: string): boolean {
  const kind = (text: string) => KINDS.findIndex((start) => start.test(plain(text)));
  if (NEGATION.test(plain(a)) !== NEGATION.test(plain(b))) return true;
  return kind(a) >= 0 && kind(b) >= 0 && kind(a) !== kind(b);
}

function plain(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

/** Tira plural e terminações: junta "hospedar" e "hospedagem", mas não "produto" e "produção". */
function stem(word: string): string {
  const one = word.replace(/oes$/, 'ao').replace(/([rz])es$/, '$1').replace(/([aeo])is$/, '$1l').replace(/ns$/, 'm').replace(/s$/, '');
  return one.replace(/(?<=.{5})(?:agem|encia|acao)$|(?<=.{4})(?:ad[ao]|id[ao]|[ei]r|[eo])$|(?<=.{3})(?:a[rm]|a)$/, '');
}
