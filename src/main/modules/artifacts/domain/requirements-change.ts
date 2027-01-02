import { isMap, isSeq, parseDocument, type Document, type YAMLMap, type YAMLSeq } from 'yaml';
import type { RequirementChange, RequirementSnapshot, SpeechQuote, StageApproval } from '../../../../shared/contracts';
import { parseMarkdown, type Block, type Inline } from '../../../../shared/markdown';
import { newBudget, pairWords, type Budget, type Segment } from '../../../../shared/word-diff';
import { formalDate, formalMeetingIds } from './pdf-document';
import { originRef, questionText, quoteLookup, SECTIONS, type QuoteLookup, type RemovedItem, type MeetingSegments, type Origin, type RequirementItem, type Requirements } from './requirements';

/** A mudança entre a versão aprovada e a atual dos requisitos (ADR-0037). */
export interface RequirementsChange {
  items: RequirementChange[];
  others: string[];
}

/** Compara as duas versões por ID. A ordem dos itens no arquivo não conta. */
export function compareRequirements(before: Requirements, after: Requirements, meetings: MeetingSegments): RequirementsChange {
  return prepareChange(before, after).withQuotes(meetings);
}

/** Só os itens que mudaram precisam das falas do antes, do depois e da retirada. */
export function prepareChange(before: Requirements, after: Requirements) {
  const names = new Set<string>();
  let removals: Map<string, RemovedItem> | undefined;
  const changes: Array<{
    id: string;
    previous: RequirementItem | undefined;
    current: RequirementItem | undefined;
    reason: string;
    origin: Origin | null;
  }> = [];
  for (const { field } of SECTIONS) {
    const old = new Map(before[field].map((i) => [i.id, i]));
    const current = new Map(after[field].map((i) => [i.id, i]));
    for (const id of new Set([...old.keys(), ...current.keys()])) {
      const previous = old.get(id);
      const updated = current.get(id);
      if (previous && updated && same(previous, updated)) continue;
      if (!updated && !removals) {
        removals = new Map();
        // Mesmo com IDs duplicados, vale o primeiro registro de retirada.
        for (const item of after.removed) if (!removals.has(item.id)) removals.set(item.id, item);
      }
      const removed = updated ? undefined : removals?.get(id);
      const origin = updated ? updated.origin : (removed?.origin ?? null);
      // A fala que já estava na versão aprovada não explica o que mudou depois dela.
      const sameOrigin = previous && same(previous.origin, origin);
      const newOrigin = sameOrigin ? null : origin;
      for (const source of [previous?.origin, updated?.origin, newOrigin]) {
        if (source) names.add(source.meeting);
      }
      changes.push({ id, previous, current: updated, reason: removed?.reason ?? '', origin: newOrigin });
    }
  }
  return {
    names,
    withQuotes(meetings: MeetingSegments): RequirementsChange {
      const lookup = quoteLookup(meetings);
      return {
        items: changes.map(({ id, previous, current, reason, origin }) => ({
          id,
          before: previous ? snapshot(previous, lookup) : null,
          after: current ? snapshot(current, lookup) : null,
          reason,
          speech: origin && quote(origin, lookup),
        })),
        others: [
          ...listChanges('Glossário', before.glossary.map((g) => [g.term, g.definition]), after.glossary.map((g) => [g.term, g.definition])),
          ...listChanges('Pergunta em aberto', before.questions.map((q) => [q.id, questionText(q)]), after.questions.map((q) => [q.id, questionText(q)])),
        ],
      };
    },
  };
}

/** O documento que o cliente recebe: só a mudança, com antes, depois e a fala de cada item. */
export function changeBlocks(projectName: string, approved: StageApproval, change: RequirementsChange): Block[] {
  const out = parseMarkdown(
    `# Mudança nos requisitos de ${projectName}\n\nEste documento mostra só o que muda na versão aprovada por ${approved.by} em ${formalDate(approved.date)}. O que não aparece aqui continua como foi aprovado.`,
  );
  const groups = [
    { title: 'O que muda', items: change.items.filter((i) => i.before && i.after) },
    { title: 'O que entra', items: change.items.filter((i) => !i.before) },
    { title: 'O que sai', items: change.items.filter((i) => !i.after) },
  ];
  const budget = newBudget();
  for (const { title, items } of groups) {
    if (!items.length) continue;
    out.push(...parseMarkdown(`## ${title}`));
    for (const item of items) out.push(...parseMarkdown(`### ${item.id}`), ...itemBlocks(item, budget));
  }
  if (change.others.length) out.push(...parseMarkdown(['## Glossário e perguntas em aberto', '', ...change.others.map((o) => `- ${o}`)].join('\n')));
  return out;
}

function itemBlocks({ before, after, reason, speech }: RequirementChange, budget: Budget): Block[] {
  const out: Block[] = [];
  const add = (markdown: string) => out.push(...parseMarkdown(markdown));
  if (before && after && before.text === after.text && same(before.criteria, after.criteria)) {
    add(`${after.text}\n\n_O texto não mudou, só a fala de origem._`);
  } else {
    const criteria = !before || !after || !same(before.criteria, after.criteria);
    const old = before && snapshotBlocks(before, criteria && !!after);
    const now = after && snapshotBlocks(after, criteria);
    if (old && now) {
      markWords(old.text, now.text, budget);
      markWords(old.criteria, now.criteria, budget);
    }
    const show = (label: string, { text, criteria: list }: SnapshotBlocks) => {
      add(`**${label}**`);
      out.push(...text);
      if (list.length) add('Critérios de aceite:');
      out.push(...list);
    };
    if (old) show('Antes', old);
    if (now) show(old ? 'Depois' : 'Novo', now);
    if (old && now && !criteria) add('_Os critérios de aceite não mudam._');
  }
  if (reason) add(`**Motivo:** ${reason}`);
  add(`**Fala que motivou:** ${speech ? originRef(speech) : 'nenhuma fala nova explica esta mudança.'}`);
  if (speech?.quote) add(`> ${speech.speaker}: "${speech.quote}"`);
  return out;
}

interface SnapshotBlocks {
  text: Block[];
  criteria: Block[];
}

function snapshotBlocks(item: RequirementSnapshot, criteria: boolean): SnapshotBlocks {
  return { text: parseMarkdown(item.text), criteria: criteria ? parseMarkdown(item.criteria.map((c) => `- ${c}`).join('\n')) : [] };
}

/** Marca nos blocos as palavras que mudaram. Compara o texto como ele sai no papel, para a marca não o alterar. */
function markWords(before: Block[], after: Block[], budget: Budget): void {
  const [old, now] = [textLines(before), textLines(after)];
  const plain = (line: Inline[]) => line.map(printed).join('');
  const { removed, added } = pairWords(old.map(plain), now.map(plain), budget);
  old.forEach((line, i) => removed[i] && markLine(line, 'del', removed[i]));
  now.forEach((line, i) => added[i] && markLine(line, 'ins', added[i]));
}

function textLines(blocks: Block[]): Inline[][] {
  return blocks.flatMap((b) => (b.kind === 'quote' ? textLines(b.blocks) : b.kind === 'list' ? b.items : b.kind === 'table' ? [b.header, ...b.rows].flat() : 'inline' in b ? [b.inline] : []));
}

function printed(part: Inline): string {
  return formalMeetingIds(part.text);
}

/** Reparte os pedaços da linha entre os trechos dela (texto, negrito, link), que continuam inteiros. */
function markLine(line: Inline[], tag: 'del' | 'ins', segments: Segment[]): void {
  let start = 0;
  for (const part of line) {
    const end = start + printed(part).length;
    let at = 0;
    const own = segments.flatMap(({ text, changed }) => {
      const piece = text.slice(Math.max(0, start - at), Math.max(0, end - at));
      at += text.length;
      return piece ? [{ text: piece, changed }] : [];
    });
    part.words = { tag, segments: own };
    start = end;
  }
}

/**
 * Devolve um item à versão aprovada no próprio yaml, sem tocar nos outros: o que entrou sai, o que
 * mudou volta e o que saiu reaparece no lugar. As perguntas sobre ele acompanham.
 */
export function withdrawItem(current: string, approved: string, id: string): string {
  const doc = parseDocument(current);
  const base = parseDocument(approved);
  const section = SECTIONS.find((s) => id.startsWith(`${s.prefix}-`));
  if (!section) throw new Error(`ID desconhecido: ${id}`);

  const old = find(seq(base, section.key), id);
  if (old) put(ensureSeq(doc, section.key), old, seq(base, section.key));
  else drop(seq(doc, section.key), id);
  drop(seq(doc, 'removidos'), id);
  if (!seq(doc, 'removidos')?.items.length) doc.delete('removidos');

  const oldQuestions = seq(base, 'perguntas');
  for (const question of maps(seq(doc, 'perguntas'))) {
    const key = String(question.get('id'));
    const before = find(oldQuestions, key);
    const asked = about(before).includes(id);
    if (asked === about(question).includes(id)) continue;
    const next = asked ? [...about(question), id] : about(question).filter((i) => i !== id);
    // Pergunta que só existia por causa do item que saiu não tem mais o que perguntar.
    if (!next.length && !before) drop(seq(doc, 'perguntas'), key);
    else question.set('sobre', doc.createNode(next, { flow: true }));
  }
  for (const question of maps(oldQuestions)) {
    if (!about(question).includes(id) || find(seq(doc, 'perguntas'), String(question.get('id')))) continue;
    const back = question.clone() as YAMLMap;
    back.set('sobre', doc.createNode([id], { flow: true }));
    put(ensureSeq(doc, 'perguntas'), back, oldQuestions);
  }
  return doc.toString({ lineWidth: 0 });
}

function seq(doc: Document, key: string): YAMLSeq | null {
  const value = doc.get(key);
  return isSeq(value) ? value : null;
}

function ensureSeq(doc: Document, key: string): YAMLSeq {
  const found = seq(doc, key);
  if (found) return found;
  const created = doc.createNode([]) as YAMLSeq;
  doc.set(key, created);
  return created;
}

function maps(list: YAMLSeq | null): YAMLMap[] {
  return (list?.items ?? []).filter((i): i is YAMLMap => isMap(i));
}

function find(list: YAMLSeq | null, id: string): YAMLMap | undefined {
  return maps(list).find((i) => String(i.get('id')).trim() === id);
}

function drop(list: YAMLSeq | null, id: string): void {
  if (list) list.items = list.items.filter((i) => !isMap(i) || String(i.get('id')).trim() !== id);
}

/** Troca o item de mesmo ID, ou o põe depois do vizinho que o antecedia em `order`. */
function put(list: YAMLSeq, node: YAMLMap, order: YAMLSeq | null): void {
  const id = String(node.get('id')).trim();
  const at = list.items.findIndex((i) => isMap(i) && String(i.get('id')).trim() === id);
  if (at >= 0) {
    list.items[at] = node.clone();
    return;
  }
  const siblings = maps(order).map((i) => String(i.get('id')).trim());
  const previous = siblings.slice(0, siblings.indexOf(id)).reverse();
  const present = list.items.map((i) => (isMap(i) ? String(i.get('id')).trim() : ''));
  const neighbor = previous.find((p) => present.includes(p));
  list.items.splice(neighbor ? present.indexOf(neighbor) + 1 : 0, 0, node.clone());
  // Uma lista que era `[]` escreveria o item inteiro numa linha.
  list.flow = false;
}

function about(question: YAMLMap | undefined): string[] {
  const value = question?.get('sobre');
  return isSeq(value) ? (value.toJSON() as unknown[]).map(String) : [];
}

function listChanges(what: string, before: [string, string][], after: [string, string][]): string[] {
  const old = new Map(before);
  const current = new Map(after);
  const out: string[] = [];
  for (const [key, value] of current) {
    const was = old.get(key);
    if (was === undefined) out.push(`${what}, entra ${key}: ${value}`);
    else if (was !== value) out.push(`${what}, muda ${key}: de "${was}" para "${value}"`);
  }
  for (const [key, value] of old) if (!current.has(key)) out.push(`${what}, sai ${key}: ${value}`);
  return out;
}

function snapshot(item: RequirementItem, lookup: QuoteLookup): RequirementSnapshot {
  return { text: item.text, criteria: item.criteria, speech: item.origin && quote(item.origin, lookup) };
}

function quote(origin: Origin, lookup: QuoteLookup): SpeechQuote {
  const segment = lookup(origin);
  return { ...origin, speaker: origin.speaker || segment?.speaker || '', quote: segment?.text.trim() ?? '' };
}

function same(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}
