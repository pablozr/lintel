import type { AnsweredHunch, ArchitectureDecision } from './contracts';

type Decision = Pick<ArchitectureDecision, 'id' | 'title' | 'framing' | 'alternatives'>;

/** Palavras que aparecem em qualquer pergunta: não dizem do que ela trata. */
const COMMON = new Set(
  'como onde quem qual quais quando que para pela pelo pelas pelos com sem uma uns dos das nos nas por entre sobre cada sistema aplicacao servidor servico dados usar usa fica ficam guardar vai seu sua ele ela nao mais dentro proprio deve devem pode podem ser esta estao tem mesmo mesma sai saem chega chegam'
    .split(' ')
    .map(stem),
);

/** Medidos nas arquiteturas dos evals (ADR-0054). A pergunta pesa à parte: opções como "Banco próprio" servem a muitos assuntos. */
const MIN_SCORE = 0.45;
const MIN_QUESTION = 0.6;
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
      .map((decision, i) => ({ decision, text: texts[i]!, score: share(asked, texts[i]!) }))
      .sort((a, b) => b.score - a.score);
    // Sem a pergunta da decisão (arquitetura antiga), o título já é a escolha: não há com que comparar.
    if (!first?.decision.framing || first.score < MIN_SCORE || first.score - (second?.score ?? 0) < MIN_LEAD) continue;
    const subject = words(first.decision.framing.question);
    const shared = [...question].filter((word) => subject.has(word));
    // As mesmas palavras em outra ordem trocam os papéis: "a loja avisa o estoque" e "o estoque avisa a loja".
    const sameOrder = [...subject].filter((word) => question.has(word)).every((word, i) => word === shared[i]);
    if (share(question, first.text) < MIN_QUESTION || !shared.length || !sameOrder) continue;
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
  const plain = text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  return new Set((plain.match(/[\p{L}\p{N}]{3,}/gu) ?? []).map(stem).filter((word) => !COMMON.has(word)));
}

/** O começo da palavra junta "hospedar" e "hospedagem". */
function stem(word: string): string {
  return word.slice(0, 5);
}
