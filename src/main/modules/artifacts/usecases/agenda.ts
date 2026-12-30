import type { AgendaView } from '../../../../shared/contracts';
import { agendaItems, agendaMarkdown, agendaSources, AGENDA_FILE, agendaYaml, buildAgenda, markAgenda, questionKey, readAgenda, readQuestions, type AgendaFacts } from '../domain/agenda';
import { compareMeetings, countCitations, coverageLists, gapKey } from '../domain/coverage';
import type { ArtifactsDeps } from '../ports';
import { inspectCoverage } from './load-coverage';
import { REQUIREMENTS_FILES } from '../domain/requirements';

const ATA = /^(\d{4}-\d{2}-\d{2}-\d{4}(?:-\d+)?)\.md$/;

/** A pauta gravada, com a situação de cada item lida dos arquivos agora. */
export async function loadAgenda(deps: Pick<ArtifactsDeps, 'files'>, dir: string): Promise<AgendaView> {
  const { agenda, errors, facts, meetings, problems } = await inspect(deps, dir);
  const newest = latest(meetings);
  const newMeeting = agenda && newest && compareMeetings(newest, agenda.lastMeeting ?? '') > 0 ? newest : null;
  const items = agenda ? agendaItems(agenda, facts, meetings, !!newMeeting) : [];
  return {
    broken: errors.length > 0,
    built: agenda ? { date: agenda.date, lastMeeting: agenda.lastMeeting } : null,
    newMeeting,
    items,
    left: agenda?.left.length ?? 0,
    problems: [...errors, ...problems],
    markdown: agenda ? agendaMarkdown(agenda.date, items, agenda.left.length) : null,
  };
}

/** Monta a pauta com o que há nos arquivos e grava a foto, num commit só dela (ADR-0043). */
export function buildNextAgenda(deps: Pick<ArtifactsDeps, 'files' | 'stages' | 'commits' | 'clock' | 'agentActive'>, projectId: string): Promise<AgendaView> {
  return inTurn(projectId, async () => {
    const { dir } = await deps.stages.stage(projectId, 'requisitos');
    const { agenda, errors, facts, meetings, found } = await inspect(deps, dir);
    refuse(errors);
    const next = buildAgenda(agenda, found, facts, deps.clock.now(), latest(meetings));
    await save(deps, projectId, dir, agendaYaml(next), 'projeto: monta a pauta da próxima reunião');
    return loadAgenda(deps, dir);
  });
}

/** A pessoa marca ou desmarca um item. A marca dela vence o que os arquivos dizem. */
export function markAgendaItem(deps: Pick<ArtifactsDeps, 'files' | 'stages' | 'commits' | 'agentActive'>, projectId: string, key: string, done: boolean): Promise<AgendaView> {
  return inTurn(projectId, async () => {
    const { dir } = await deps.stages.stage(projectId, 'requisitos');
    const source = await deps.files.read(dir, AGENDA_FILE);
    const { agenda, errors } = source === null ? { agenda: null, errors: [] } : readAgenda(source);
    refuse(errors);
    const next = agenda && markAgenda(agenda, key, done);
    if (!next) throw new Error('O item não está mais na pauta.');
    await save(deps, projectId, dir, agendaYaml(next), 'projeto: marca um item da pauta');
    return loadAgenda(deps, dir);
  });
}

/** A última gravação pedida em cada projeto. */
const turns = new Map<string, Promise<unknown>>();

/** Uma gravação da pauta por vez: duas juntas leriam o mesmo arquivo, e a segunda apagaria a primeira. */
function inTurn<T>(projectId: string, task: () => Promise<T>): Promise<T> {
  const turn = (turns.get(projectId) ?? Promise.resolve()).then(task);
  // A falha vai para quem pediu, e não para o pedido seguinte.
  turns.set(projectId, turn.catch(() => undefined));
  return turn;
}

function refuse(errors: readonly string[]): void {
  if (errors.length) throw new Error(`O arquivo ${AGENDA_FILE} está com erro. Conserte-o antes: o Lintel não grava por cima.`);
}

/** Com o agente trabalhando, recusa: o que mudasse agora seria dado como dele e desfeito (ADR-0020). */
async function save(deps: Pick<ArtifactsDeps, 'files' | 'commits' | 'agentActive'>, projectId: string, dir: string, text: string, message: string): Promise<void> {
  if ((await deps.files.read(dir, AGENDA_FILE)) === text) return;
  // Conferido logo antes de gravar, sem espera no meio.
  if (deps.agentActive(projectId)) throw new Error('O agente está trabalhando neste projeto. Espere ele terminar para mudar a pauta.');
  await deps.files.write(dir, AGENDA_FILE, text);
  await deps.commits.commit(dir, [AGENDA_FILE], message);
}

async function inspect({ files }: Pick<ArtifactsDeps, 'files'>, dir: string) {
  const [coverage, source, yaml, atas] = await Promise.all([
    inspectCoverage({ files }, dir),
    files.read(dir, AGENDA_FILE),
    files.read(dir, REQUIREMENTS_FILES.source),
    files.list(dir, 'ata'),
  ]);
  const { meetings, decisions } = coverage;
  const questions = readQuestions(yaml);
  const citations = questions ? countCitations(questions.requirements) : null;
  const meeting = atas.flatMap((name) => ATA.exec(name)?.[1] ?? []).sort(compareMeetings).at(-1);
  const ata = meeting ? await files.read(dir, `ata/${meeting}.md`) : null;
  const facts: AgendaFacts = {
    questions: questions && new Set(questions.questions.map(questionKey)),
    allQuestionsRead: !!questions?.complete,
    citations,
    dismissed: decisions && new Set(decisions.filter((d) => d.decision === 'nao').map((d) => gapKey(d.origin))),
  };
  // Só as falas ainda sem decisão: a que a pessoa já pediu ao agente não volta à pauta.
  const speeches = questions ? coverageLists(coverage.gaps ?? [], decisions ?? [], questions.requirements, meetings).gaps.filter((g) => !g.asked) : [];
  const found = agendaSources({ questions: questions?.questions ?? [], ata: ata === null ? null : { meeting: meeting!, text: ata }, speeches, citations, meetings });
  const saved = source === null ? { agenda: null, errors: [] } : readAgenda(source);
  const problems = [
    ...(questions?.complete ? [] : [`Não deu para ler todas as perguntas em ${REQUIREMENTS_FILES.source}. A situação das que faltam é desconhecida.`]),
    ...coverage.problems,
    ...coverage.decisionProblems,
  ];
  return { agenda: saved.agenda, errors: saved.errors, facts, meetings, found, problems };
}

function latest(meetings: ReadonlyMap<string, unknown>): string | null {
  return [...meetings.keys()].sort(compareMeetings).at(-1) ?? null;
}
