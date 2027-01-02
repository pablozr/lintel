import type { Architecture } from './contracts';

/** O que identifica cada decisão. Mudou, o palpite ligado a ela deixa de valer (ADR-0054). */
export function decisionsVersion(decisions: Architecture['decisions']): string {
  return JSON.stringify(decisions.map((d) => [d.id, d.title, d.framing?.question ?? null]));
}
