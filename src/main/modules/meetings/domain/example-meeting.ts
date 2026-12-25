import type { MeetingNote } from '../../../../shared/contracts';
import type { MeetingMeta } from './meeting';
import type { Speaker, Transcript, TranscriptSegment, Word } from './transcript';

/**
 * A reunião que vem com o app, para chegar à primeira ata sem gravar nada. Pessoas e padaria são
 * inventadas. Não use este texto no eval, nem um roteiro do eval aqui: os dois se contaminariam (ADR-0014).
 */
const LINES: readonly [Speaker, string][] = [
  ['voce', 'Oi, gente, obrigado por virem. A ideia hoje é entender como funcionam as encomendas da padaria e o que o sistema precisa fazer primeiro.'],
  ['sistema:1', 'Oi! Eu sou a Célia, dona da Trigo Bom. O Renan está aqui comigo, ele cuida da produção.'],
  ['sistema:2', 'Bom dia. Eu entro às quatro da manhã, então quem sofre com encomenda errada sou eu.'],
  ['voce', 'E como a encomenda chega hoje?'],
  ['sistema:1', 'Pelo WhatsApp e no balcão. A atendente anota num caderno. São umas quarenta por dia, e no fim de semana passa de cem.'],
  ['sistema:2', 'E o caderno fica lá na frente. Eu só vejo quando chego. Semana passada saíram três bolos com a data errada porque eu não entendi a letra.'],
  ['voce', 'Então o principal é a produção enxergar a encomenda certa, na hora certa.'],
  ['sistema:2', 'Isso. Eu preciso de uma lista do dia, por horário de retirada, com o que tem que sair do forno primeiro.'],
  ['sistema:1', 'E eu quero que a atendente registre no computador do balcão: nome, telefone, produto, quantidade, data e hora da retirada.'],
  ['voce', 'O cliente vai fazer o pedido sozinho, por um site?'],
  ['sistema:1', 'Não, agora não. Primeiro só a equipe usa. Site para cliente fica para depois, se isso der certo.'],
  ['voce', 'Combinado, então a primeira versão é só para a equipe. Tem algum limite de antecedência?'],
  ['sistema:2', 'Bolo decorado precisa de quarenta e oito horas. O resto eu consigo de um dia para o outro, se entrar até as seis da tarde.'],
  ['sistema:1', 'O sistema podia não deixar marcar bolo decorado para antes disso. Hoje a atendente aceita e depois a gente liga pedindo desculpa.'],
  ['voce', 'Certo, ele bloqueia. E pagamento, entra?'],
  ['sistema:1', 'Só anotar se o sinal foi pago. A gente cobra metade adiantado nas encomendas acima de cem reais. O resto continua na maquininha.'],
  ['sistema:2', 'Ah, e quando cancelam? Já fiz bolo que o cliente tinha desistido na véspera.'],
  ['voce', 'O cancelamento tira da lista na hora e fica registrado quem cancelou. Pode ser?'],
  ['sistema:1', 'Pode. Só não sei o que fazer com o sinal quando a pessoa cancela em cima da hora. Preciso pensar nisso com o meu contador.'],
  ['voce', 'Fica em aberto, então. Você me responde até sexta?'],
  ['sistema:1', 'Respondo até sexta.'],
  ['sistema:2', 'Eu mando hoje as fotos do caderno, para você ver como é uma encomenda de verdade.'],
  ['voce', 'Ótimo. Eu trago um desenho das duas telas, a do balcão e a da produção, na quinta que vem. Vocês querem começar a usar quando?'],
  ['sistema:1', 'Antes da Páscoa, sem falta. É quando o caderno não dá conta.'],
  ['voce', 'Fechado. Obrigado, até quinta.'],
];

const NAMES: Record<Speaker, string> = { 'sistema:1': 'Célia', 'sistema:2': 'Renan' };

/** Ritmo de fala em português, para os tempos parecerem de uma conversa. */
const WORD_MS = 380;
const PAUSE_MS = 700;

export interface ExampleMeeting {
  meta: MeetingMeta;
  transcript: Transcript;
  notes: MeetingNote[];
}

/** Sempre a mesma pasta e a mesma data: é assim que o app sabe que o projeto já tem o exemplo. */
export function exampleMeeting(): ExampleMeeting {
  const segments: TranscriptSegment[] = [];
  let at = 1_000;
  for (const [speaker, text] of LINES) {
    const words: Word[] = text.split(' ').map((word, i) => ({
      startMs: at + i * WORD_MS,
      endMs: at + (i + 1) * WORD_MS,
      text: i === 0 ? word : ` ${word}`,
    }));
    const endMs = at + words.length * WORD_MS;
    segments.push({ startMs: at, endMs, speaker, track: speaker === 'voce' ? 'mic' : 'sistema', text, words });
    at = endMs + PAUSE_MS;
  }
  const start = new Date(2026, 11, 10, 10, 0);
  const durationSec = Math.ceil(at / 1000);
  return {
    meta: {
      id: '2026-12-10-1000',
      mode: 'online',
      headphones: true,
      micLabel: '',
      startedAt: start.toISOString(),
      endedAt: new Date(start.getTime() + durationSec * 1000).toISOString(),
      durationSec,
      interrupted: false,
      example: true,
    },
    transcript: { model: 'exemplo', segments, names: NAMES },
    notes: [{ at: Math.round((segments.at(-2)?.startMs ?? 0) / 1000), text: 'Prazo: antes da Páscoa' }],
  };
}
