import { createHash } from 'node:crypto';
import type { IssueAction, IssueView } from '../../../../shared/contracts';
import { oneLine } from './adrs';
import type { RequirementItem } from './requirements';
import { phaseViews, type Roadmap } from './roadmap';

/** O repositório de Issues do projeto, fora das pastas das etapas (ADR-0038). */
export const GITHUB_FILE = 'projeto/github.yaml';
/** O GitHub recusa título maior que isto. */
const TITLE_LIMIT = 256;
const END = '<!-- /lintel -->';

/** Uma fase ou tarefa do roadmap como issue; as ligações são por chave (`fase-1`, `T-01`). */
export interface IssueDraft {
  key: string;
  title: string;
  content: string;
  parent: string | null;
  blockedBy: string[];
}

/** Uma issue que já está no GitHub; as ligações são por endereço. */
export interface TrackedIssue {
  number: number;
  url: string;
  title: string;
  body: string;
  closed: boolean;
  parent: string | null;
  blockedBy: string[];
}

export interface PlannedIssue {
  draft: IssueDraft;
  current: TrackedIssue | null;
  action: IssueAction;
}

export interface IssuePlan {
  /** Inclui as issues que saíram do roadmap, mesmo fechadas, para desfazer vínculos antigos. */
  urls: ReadonlyMap<string, string>;
  issues: PlannedIssue[];
  /** Issues abertas de fases e tarefas que não estão mais no roadmap. */
  gone: TrackedIssue[];
}

/** O que muda numa issue que existe; só os campos presentes são enviados. */
export interface IssueChange {
  title?: string;
  body?: string;
  parent?: string;
  block: string[];
  unblock: string[];
}

/** `dono/repositorio`, também a partir do endereço da página ou do `git remote`. */
export function parseRepository(value: string): string | null {
  const match = value.trim().match(/^(?:https:\/\/github\.com\/|git@github\.com:)?([A-Za-z0-9][A-Za-z0-9-]*)\/([A-Za-z0-9._-]+?)(?:\.git)?\/?$/);
  return match && !/^\.+$/.test(match[2]!) ? `${match[1]}/${match[2]}` : null;
}

/** As fases e, logo depois de cada uma, as tarefas dela em ondas: ninguém vem antes daquilo de que depende. */
export function issueDrafts(roadmap: Roadmap, items: ReadonlyMap<string, RequirementItem>, adrTitles: ReadonlyMap<string, string>): IssueDraft[] {
  return phaseViews(roadmap).flatMap((phase) => {
    const parent = `fase-${phase.number}`;
    const name = `Fase ${phase.number}: ${phase.name}`;
    const requirements = phase.requirements.flatMap((id) => {
      const item = items.get(id);
      return [`- **${id}.** ${item?.text ? safe(item.text) : 'Requisito não encontrado.'}`, ...(item?.criteria ?? []).map((c) => `  - ${safe(c)}`)];
    });
    const content = [
      safe(phase.goal),
      ...section('Pronto quando', phase.done.map((d) => `- [ ] ${safe(d.criterion)} **Verificar:** ${safe(d.check)}`)),
      ...section('Fica fora', bullets(phase.outside)),
      ...section('Entregáveis', bullets(phase.deliverables)),
      ...section('Requisitos', requirements),
      ...section('Decisões', phase.adrs.map((n) => `- ADR ${n}${adrTitles.get(n) ? `: ${safe(adrTitles.get(n)!)}` : ''}`)),
      ...section('Notas', bullets(phase.notes)),
    ].join('\n');
    return [
      { key: parent, title: cut(name), content, parent: null, blockedBy: phase.dependsOn.map((n) => `fase-${n}`) },
      ...phase.waves.flatMap((wave, i) =>
        wave.map((task) => ({
          key: task.id,
          title: cut(`${task.id}: ${oneLine(task.task)}`),
          content: `${safe(task.task)}\n\n${safe(name)}, onda ${i + 1}.`,
          parent,
          blockedBy: task.dependsOn,
        })),
      ),
    ];
  });
}

/** O roadmap contra o que está no GitHub. Se duas issues têm a mesma chave, vale a mais antiga. */
export function planIssues(projectId: string, drafts: readonly IssueDraft[], tracked: readonly TrackedIssue[]): IssuePlan {
  const byKey = new Map<string, { issue: TrackedIssue; digest: string }>();
  for (const issue of [...tracked].sort((a, b) => a.number - b.number)) {
    const mark = readMark(projectId, issue.body);
    if (mark && !byKey.has(mark.key)) byKey.set(mark.key, { issue, digest: mark.digest });
  }
  const urls = new Map([...byKey].map(([key, { issue }]) => [key, issue.url]));
  const keys = new Set(drafts.map((d) => d.key));
  return {
    urls,
    issues: drafts.map((draft) => {
      const found = byKey.get(draft.key);
      if (!found) return { draft, current: null, action: 'criar' };
      const { issue, digest } = found;
      const rewritten = digest !== digestOf(draft);
      if (issue.closed) return { draft, current: issue, action: rewritten ? 'fechada' : 'igual' };
      const { parent, block, unblock } = linkChanges(draft, issue, urls);
      // Quem depende de uma issue que ainda vai nascer também muda.
      const waits = [draft.parent, ...draft.blockedBy].some((key) => key !== null && !urls.has(key));
      return { draft, current: issue, action: rewritten || parent || block.length || unblock.length || waits ? 'atualizar' : 'igual' };
    }),
    gone: [...byKey].filter(([key, { issue }]) => !keys.has(key) && !issue.closed).map(([, { issue }]) => issue),
  };
}

/** O que mandar para uma issue que existe; `urls` já tem as que nasceram antes dela. */
export function issueChange(projectId: string, draft: IssueDraft, issue: TrackedIssue, urls: ReadonlyMap<string, string>): IssueChange {
  const links = linkChanges(draft, issue, urls);
  if (readMark(projectId, issue.body)?.digest === digestOf(draft)) return links;
  return { ...links, title: draft.title, body: mergeBody(projectId, issue.body, issueBody(projectId, draft)) };
}

/** As ligações que faltam e as que sobraram. As que o time fez com issues de fora do roadmap ficam. */
function linkChanges(draft: IssueDraft, issue: TrackedIssue, urls: ReadonlyMap<string, string>): Pick<IssueChange, 'parent' | 'block' | 'unblock'> {
  const own = new Set(urls.values());
  const wanted = draft.blockedBy.flatMap((key) => urls.get(key) ?? []);
  const parent = draft.parent ? urls.get(draft.parent) : undefined;
  return {
    ...(parent && parent !== issue.parent && (!issue.parent || own.has(issue.parent)) ? { parent } : {}),
    block: wanted.filter((url) => !issue.blockedBy.includes(url)),
    unblock: issue.blockedBy.filter((url) => own.has(url) && !wanted.includes(url)),
  };
}

export function issueBody(projectId: string, draft: IssueDraft): string {
  return `${markPrefix(projectId)}${draft.key}:${digestOf(draft)} -->\n${draft.content}\n${END}`;
}

/** O começo do marcador, que diz quais issues do repositório são deste projeto. */
export function markPrefix(projectId: string): string {
  return `<!-- lintel:${projectId}:`;
}

export function issueViews(plan: IssuePlan): { items: IssueView[]; gone: IssueView[] } {
  return {
    items: plan.issues.map(({ draft, current, action }) => ({ key: draft.key, title: draft.title, action, task: draft.parent !== null, url: current?.url ?? null })),
    gone: plan.gone.map((issue) => ({ key: String(issue.number), title: issue.title, action: 'igual', task: false, url: issue.url })),
  };
}

function readMark(projectId: string, body: string): { key: string; digest: string } | null {
  const start = body.indexOf(markPrefix(projectId));
  if (start < 0) return null;
  const match = body.slice(start + markPrefix(projectId).length).match(/^([\w-]+):([0-9a-f]+) -->/);
  return match ? { key: match[1]!, digest: match[2]! } : null;
}

/** Troca só o bloco do Lintel, e mantém marcadas as caixas dos critérios que continuam iguais. */
function mergeBody(projectId: string, old: string, block: string): string {
  const text = old.replace(/\r\n/g, '\n');
  const start = text.indexOf(markPrefix(projectId));
  const end = text.indexOf(END, start);
  // Sem o fim não dá para saber o que é do time: o texto antigo fica depois do novo.
  const before = text.slice(0, start);
  const inside = end < 0 ? '' : text.slice(start, end);
  const after = end < 0 ? `\n\n${text.slice(start).replace(/^<!-- lintel:.*?-->\n?/, '')}` : text.slice(end + END.length);
  const checked = new Set([...inside.matchAll(/^- \[[xX]\] (.+)$/gm)].map((m) => m[1]!));
  return before + block.replace(/^- \[ \] (.+)$/gm, (line, criterion: string) => (checked.has(criterion) ? `- [x] ${criterion}` : line)) + after;
}

function digestOf(draft: IssueDraft): string {
  return createHash('sha256').update(`${draft.title}\n${draft.content}`).digest('hex').slice(0, 16);
}

/** Uma linha que não menciona ninguém no GitHub (`@angular/core` avisaria uma conta) nem fecha o marcador. */
function safe(value: string): string {
  return oneLine(value).replace(/@(?=[A-Za-z0-9])/g, '@\u200b').replace(/<!--/g, '&lt;!--');
}

function cut(title: string): string {
  return title.length <= TITLE_LIMIT ? title : `${title.slice(0, TITLE_LIMIT - 1)}…`;
}

function bullets(lines: readonly string[]): string[] {
  return lines.map((line) => `- ${safe(line)}`);
}

function section(title: string, lines: readonly string[]): string[] {
  return lines.length ? ['', `## ${title}`, '', ...lines] : [];
}
