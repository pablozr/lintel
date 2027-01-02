import { z } from 'zod';
import type { StressLens as Lens, StressPath } from '../../../../shared/contracts';
import { STRESS_FILES } from '../../../../shared/stress';
import type { Requirements } from './requirements';
import { copiedText, readYaml } from './yaml-source';

/**
 * A prova de estresse (ADR-0051): o agente procura o que ninguém pensou, olhando os requisitos por
 * poucas lentes. O código escolhe as lentes e confere os cartões; nada aqui depende de IA.
 */
/** O alvo da lacuna que não tem requisito. */
export const PROJECT_TARGET = 'projeto';
export const MAX_CARDS = 5;
const MAX_LENSES = 3;
/** Cinco cartões cabem em muito menos. Acima disso o arquivo nem é analisado. */
const MAX_SOURCE = 64_000;

export interface StressCard {
  scenario: string;
  /** ID de um requisito, ou `projeto`. */
  target: string;
  /** O que muda no projeto, para cada resposta possível. */
  paths: StressPath[];
  suggestion: string;
}

export interface StressReading {
  /** Os cartões que valem, até `MAX_CARDS`. Null com o arquivo quebrado. */
  cards: StressCard[] | null;
  /** As lentes que o agente diz ter usado. Vazia se ele não disse. */
  lenses: Lens[];
  /** Quantos o agente escreveu, com os recusados. */
  written: number;
  /** Alvos recusados: ID que não existe, item retirado ou pergunta. */
  unknown: string[];
  problems: string[];
}

const QUESTIONS: Record<Lens, string> = {
  privacidade: 'quem vê, guarda, corrige ou apaga o dado das pessoas, e o que acontece se ele vazar ou for usado para outra coisa?',
  falha: 'o que acontece se o outro sistema não responde, responde errado, responde tarde ou recebe a mesma coisa duas vezes?',
  dinheiro: 'o que acontece se um valor é cobrado, lançado ou pago em dobro, muda no meio do caminho, ou se alguém contesta depois?',
  'pre-mortem': 'passou um ano e o projeto fracassou: qual foi a causa mais provável, no uso, na operação ou nas pessoas?',
};

/** O começo de palavra que chama cada lente. A ordem desempata. */
const SIGNS: readonly [Exclude<Lens, 'pre-mortem'>, RegExp][] = [
  ['privacidade', words('cpf|rg\\b|telefones?|celular d|endereços?|nascimento|pacientes?|alunos?|prontuári|saúde|biometri|dados? pessoa|lgpd|salários?|localização|fotos?')],
  ['falha', words('apis?\\b|erp\\b|crm\\b|webhook|integra(?!l|nte)|importar|sincroni|whatsapp|sms\\b|gateway|webservice|web service|serviço extern|sistema extern|certificado digital')],
  ['dinheiro', words('r\\$|preços?|pagament|pagar|cobran|cobrar|fatur|boletos?|pix\\b|descontos?|reembols|estorn|comiss|notas? fisca|crédito|financeir|multas?')],
];
/** O que o projeto deixou de fora não traz risco dele. */
const EXCLUDED = /fora d[oe] (sistema|projeto|escopo)|não se integra|não (deve )?(se )?integrar/iu;
/** "Em outro sistema" só deixa de fora quando a frase não manda o sistema fazer algo com ele. */
const ELSEWHERE = /^(?!.*(?<!\p{L})(sistemas?|app|aplicativo) (também )?(deve|precisa)).*(?<!\p{L})(em|por|no) outro sistema/isu;

function words(starts: string): RegExp {
  return new RegExp(`(?<![\\p{L}\\p{N}])(${starts})`, 'iu');
}

/** Até três lentes: o pre-mortem, sempre, e as duas com mais requisitos. */
export function chooseLenses({ functional, nonFunctional, rules }: Requirements): Lens[] {
  const texts = [...functional, ...nonFunctional, ...rules].map((item) => item.text).filter((t) => !EXCLUDED.test(t) && !ELSEWHERE.test(t));
  const matched = SIGNS.map(([lens, sign]) => ({ lens, count: texts.filter((t) => sign.test(t)).length }))
    .filter(({ count }) => count > 0)
    .sort((a, b) => b.count - a.count)
    .slice(0, MAX_LENSES - 1);
  return [...matched.map(({ lens }) => lens), 'pre-mortem'];
}

export function stressRequest(lenses: readonly Lens[]): string {
  return ['Faça a prova de estresse dos requisitos, só com estas lentes:', ...lenses.map((lens) => `- ${lens}: ${QUESTIONS[lens]}`)].join('\n');
}

/** Os caminhos de um cartão. Em texto corrido, como antes da ADR-0055, não há o que escolher. */
export const PATHS = z
  .array(
    z.object({ se: copiedText('se'), entao: copiedText('entao') }),
    'o campo muda precisa ser uma lista de caminhos, com se e entao. O texto corrido é do formato antigo: rode a prova de estresse de novo',
  )
  .min(2, 'são de 2 a 3 caminhos')
  .max(3, 'são de 2 a 3 caminhos')
  .transform((paths) => paths.map(({ se, entao }): StressPath => ({ condition: se, outcome: entao })));

const STRESS = z.object(
  {
    lentes: z.array(z.string()).catch([]),
    cartoes: z.array(
      z.object({ cenario: copiedText('cenario'), alvo: copiedText('alvo'), muda: PATHS, sugestao: copiedText('sugestao') }),
      'falta a lista cartoes (use [] se não houver)',
    ),
  },
  'o arquivo precisa ser um mapa com cartoes',
);

/** Lê os cartões. Alvo que não existe derruba o cartão, e só os primeiros `MAX_CARDS` ficam. */
export function readStress(source: string, { functional, nonFunctional, rules }: Requirements): StressReading {
  if (source.length > MAX_SOURCE) return unreadable(`O ${STRESS_FILES.cards} é grande demais para uma prova de estresse.`);
  const { data, errors } = readYaml('estresse.yaml', source, STRESS);
  if (!data) return unreadable(...errors);
  const targets = new Set([PROJECT_TARGET, ...[...functional, ...nonFunctional, ...rules].map((item) => item.id)]);
  const unknown = data.cartoes.map((card) => card.alvo).filter((target) => !targets.has(target));
  const problems = unknown.map((target) => `estresse.yaml: o alvo ${target} não é um requisito. Use um ID que existe ou "${PROJECT_TARGET}".`);
  if (data.cartoes.length > MAX_CARDS) problems.push(`estresse.yaml: são ${data.cartoes.length} cartões, e o limite é ${MAX_CARDS}. Valem os primeiros.`);
  const cards = data.cartoes
    .filter((card) => targets.has(card.alvo))
    .slice(0, MAX_CARDS)
    .map((card) => ({ scenario: card.cenario, target: card.alvo, paths: card.muda, suggestion: card.sugestao }));
  const lenses = (Object.keys(QUESTIONS) as Lens[]).filter((lens) => data.lentes.includes(lens));
  return { cards, lenses, written: data.cartoes.length, unknown, problems };
}

export function unreadable(...problems: string[]): StressReading {
  return { cards: null, lenses: [], written: 0, unknown: [], problems };
}
