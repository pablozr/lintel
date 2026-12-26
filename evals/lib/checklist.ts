import { parse } from 'yaml';

/** As etapas que o eval de agente mede (fase 4). */
export const EVAL_STAGES = ['ata', 'requisitos'] as const;
export type EvalStage = (typeof EVAL_STAGES)[number];
/** A arquitetura e o roadmap entram sem gabarito: tudo neles é conferido por código (`evals/arquitetura.ts`, `evals/roadmap.ts`). */
export type AnyEvalStage = EvalStage | 'arquitetura' | 'roadmap';

export interface RequiredItem {
  id: string;
  fato: string;
  /** O tempo da fala na transcrição de referência, como `12:40`. */
  fonte: string | null;
  tipo: string | null;
}

/** O gabarito de uma etapa, escrito antes de rodar qualquer agente (`docs/evals/README.md`). */
export interface StageChecklist {
  obrigatorios: RequiredItem[];
  proibidos: string[];
  perguntas: string[];
}

export type Checklist = Partial<Record<EvalStage, StageChecklist>>;

export type JudgeItemKind = 'obrigatorio' | 'proibido' | 'pergunta';

/** Um item que o juiz procura no documento. */
export interface JudgeItem {
  id: string;
  kind: JudgeItemKind;
  texto: string;
}

/** Lê o `checklist.yaml` de um caso. Formato errado lança com o motivo. */
export function parseChecklist(text: string): Checklist {
  const data: unknown = parse(text);
  if (!isRecord(data)) throw new Error('O checklist.yaml precisa ser um mapa com as etapas (ata, requisitos).');
  const checklist: Checklist = {};
  for (const stage of EVAL_STAGES) {
    const raw = data[stage];
    if (raw === undefined || raw === null) continue;
    if (!isRecord(raw)) throw new Error(`${stage}: precisa ser um mapa com obrigatorios, proibidos e perguntas_em_aberto.`);
    checklist[stage] = {
      obrigatorios: list(raw['obrigatorios'], `${stage}.obrigatorios`).map((item, i) => requiredItem(item, `${stage}.obrigatorios[${i}]`)),
      proibidos: list(raw['proibidos'], `${stage}.proibidos`).map((item, i) => text1(item, `${stage}.proibidos[${i}]`)),
      perguntas: list(raw['perguntas_em_aberto'], `${stage}.perguntas_em_aberto`).map((item, i) =>
        text1(item, `${stage}.perguntas_em_aberto[${i}]`),
      ),
    };
    if (!checklist[stage].obrigatorios.length) throw new Error(stage + '.obrigatorios: informe pelo menos um fato.');
    const ids = judgeItems(stage, checklist[stage]).map((item) => item.id);
    const repeated = ids.find((id, i) => ids.indexOf(id) !== i);
    if (repeated) throw new Error(`${stage}.obrigatorios: o id ${repeated} aparece duas vezes.`);
  }
  if (!Object.keys(checklist).length) throw new Error('O checklist.yaml precisa ter ata ou requisitos.');
  return checklist;
}

/**
 * Os itens que o juiz procura: os obrigatórios com o id do gabarito, os proibidos como X1, X2… e,
 * nos requisitos, as perguntas em aberto como Q1, Q2…
 */
export function judgeItems(stage: EvalStage, checklist: StageChecklist): JudgeItem[] {
  return [
    ...checklist.obrigatorios.map((item): JudgeItem => ({ id: item.id, kind: 'obrigatorio', texto: item.fato })),
    ...checklist.proibidos.map((texto, i): JudgeItem => ({ id: `X${i + 1}`, kind: 'proibido', texto })),
    ...(stage === 'requisitos' ? checklist.perguntas.map((texto, i): JudgeItem => ({ id: `Q${i + 1}`, kind: 'pergunta', texto })) : []),
  ];
}

function requiredItem(raw: unknown, where: string): RequiredItem {
  if (!isRecord(raw)) throw new Error(`${where}: precisa ter id e fato.`);
  const id = raw['id'];
  const fato = raw['fato'];
  if (typeof id !== 'string' || !id.trim()) throw new Error(`${where}: sem id.`);
  if (typeof fato !== 'string' || !fato.trim()) throw new Error(`${where}: sem fato.`);
  return { id: id.trim(), fato: fato.trim(), fonte: optional(raw['fonte']), tipo: optional(raw['tipo']) };
}

function list(raw: unknown, where: string): unknown[] {
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw)) throw new Error(`${where}: precisa ser uma lista.`);
  return raw;
}

function text1(raw: unknown, where: string): string {
  if (typeof raw !== 'string' || !raw.trim()) throw new Error(`${where}: precisa ser um texto.`);
  return raw.trim();
}

function optional(raw: unknown): string | null {
  return raw === undefined || raw === null ? null : String(raw).trim() || null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
