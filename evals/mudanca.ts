// O eval da mudança de requisito (`docs/evals/README.md`): parte de requisitos já aprovados, acrescenta
// uma segunda reunião que mexe em dois deles e confere por código que a skill mudou só esses, com a
// fala certa. O gabarito fica em `evals/mudanca/<caso>.yaml`, marcado na própria fala.
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parse } from 'yaml';
import type { ProviderId } from '../src/shared/contracts';
import { FsArtifactFiles, refreshRequirements } from '../src/main/modules/artifacts';
import { readRequirements, REQUIREMENTS_FILES } from '../src/main/modules/artifacts/domain/requirements';
import { compareRequirements, type RequirementsChange } from '../src/main/modules/artifacts/domain/requirements-change';
import { MEETINGS_FOLDER, readTranscriptJson, transcriptFiles, transcriptMarkdown } from '../src/main/modules/meetings';
import type { AgentPort } from '../src/main/modules/workflow';
import { openDatabase } from '../src/main/platform/db';
import { GitRepo } from '../src/main/platform/git';
import { createProject, PROJECT_ID, runStage, workflowDeps, type StageOptions } from './lib/project';

export interface ChangeEvalOptions {
  root: string;
  dataset: string;
  /** Pasta com a segunda reunião e o gabarito de cada caso. */
  changes: string;
  /** Pasta com o `<caso>.yaml` de requisitos aprovados. Os IDs do gabarito são os dela. */
  requirements: string;
  reports: string;
  agents: ProviderId[];
  vezes: number;
  cases: string[];
  model: string | null;
  date: string;
  signal: AbortSignal;
}

const REQUEST = 'Atualize os requisitos com o que foi decidido na última reunião';

export interface ExpectedChange {
  kind: 'muda' | 'tira' | 'novo';
  /** O ID que muda ou sai. No item novo, ainda não existe. */
  id: string | null;
  /** O que o texto ou os critérios precisam dizer depois. */
  pattern: RegExp | null;
  /** As posições da fala que pediu e das que completam o pedido (`completa: true`). */
  lines: number[];
}

export interface SecondMeeting {
  meeting: string;
  json: string;
  clocks: string[];
  expected: ExpectedChange[];
  /** Itens que podem mudar junto, por repetirem o que mudou. */
  allowed: string[];
}

interface RawMeeting {
  reuniao: string;
  falantes: Record<string, string>;
  podem?: string[];
  falas: { de: string; texto: string; muda?: string; tira?: string; novo?: string; depois?: string; completa?: boolean }[];
}

/** Monta a transcrição da segunda reunião, com tempos estimados pelo tamanho da fala. */
export function secondMeeting(source: string): SecondMeeting {
  const raw = parse(source) as RawMeeting;
  let at = 2000;
  const linesFrom = (line: number) => {
    // As falas que completam vêm depois do pedido e antes do próximo.
    const next = raw.falas.findIndex((f, i) => i > line && (f.muda || f.tira || f.novo));
    return [line, ...raw.falas.flatMap((f, i) => (f.completa && i > line && (next === -1 || i < next) ? [i] : []))];
  };
  const segmentos = raw.falas.map(({ de, texto }) => {
    const words = texto.split(/\s+/);
    const inicioMs = at;
    at += words.length * 400 + 600;
    return {
      inicioMs,
      fimMs: at - 600,
      falante: de,
      trilha: de.startsWith('sistema') ? 'sistema' : 'mic',
      texto,
      palavras: words.map((text, i) => ({ inicioMs: inicioMs + i * 400, fimMs: inicioMs + i * 400 + 350, texto: text })),
    };
  });
  return {
    meeting: raw.reuniao,
    json: JSON.stringify({ versao: 2, modelo: 'roteiro', falantes: raw.falantes, segmentos }, null, 2),
    clocks: segmentos.map((s) => clock(s.inicioMs)),
    expected: raw.falas.flatMap((f, line): ExpectedChange[] => {
      if (f.muda) return [{ kind: 'muda', id: f.muda, pattern: f.depois ? new RegExp(f.depois, 'i') : null, lines: linesFrom(line) }];
      if (f.tira) return [{ kind: 'tira', id: f.tira, pattern: null, lines: linesFrom(line) }];
      return f.novo ? [{ kind: 'novo', id: null, pattern: new RegExp(f.novo, 'i'), lines: linesFrom(line) }] : [];
    }),
    allowed: raw.podem ?? [],
  };
}

export interface ChangeScore {
  /** Cada mudança pedida, com o que faltou nela; vazio é acerto. */
  results: { expected: ExpectedChange; id: string | null; faults: string[] }[];
  /** Itens que mudaram sem ninguém pedir. */
  extra: string[];
  problems: string[];
}

/** A fala citada precisa ser a que pediu a mudança, ou a vizinha imediata (quem confirma costuma vir logo depois). */
export function scoreChange(second: SecondMeeting, change: RequirementsChange, problems: string[] = []): ChangeScore {
  const cites = (item: RequirementsChange['items'][number], { lines }: ExpectedChange) => {
    const at = item.speech?.meeting === second.meeting ? second.clocks.findIndex((c) => seconds(c) === seconds(item.speech!.time)) : -1;
    return at >= 0 && lines.some((line) => Math.abs(at - line) <= 1);
  };
  const used = new Set<string>();
  const results = second.expected.map((expected) => {
    const item = expected.id
      ? change.items.find((i) => i.id === expected.id)
      : change.items.find((i) => !i.before && !used.has(i.id) && cites(i, expected));
    if (!item) return { expected, id: expected.id, faults: [expected.id ? 'não mudou' : 'nenhum item novo cita a fala'] };
    used.add(item.id);
    const faults: string[] = [];
    if (expected.kind === 'tira' && item.after) faults.push('não saiu');
    if (expected.kind === 'muda' && !item.after) faults.push('saiu em vez de mudar');
    const after = item.after ? [item.after.text, ...item.after.criteria].join('\n') : '';
    if (expected.pattern && item.after && !expected.pattern.test(after)) faults.push('não diz o que foi decidido');
    if (!cites(item, expected)) faults.push('não cita a fala que pediu');
    return { expected, id: item.id, faults };
  });
  // Um pedido novo pode virar dois itens (o requisito e a regra), desde que citem a mesma fala.
  const fromNew = (item: RequirementsChange['items'][number]) => !item.before && second.expected.some((e) => e.kind === 'novo' && cites(item, e));
  return {
    results,
    extra: change.items.filter((i) => !used.has(i.id) && !second.allowed.includes(i.id) && !fromNew(i)).map((i) => i.id),
    problems,
  };
}

const clean = (score: ChangeScore) => !score.extra.length && !score.problems.length && score.results.every((r) => !r.faults.length);

interface ChangeRun {
  agent: ProviderId;
  caso: string;
  n: number;
  score: ChangeScore | null;
  change: RequirementsChange | null;
  /** Quantos itens a versão aprovada tinha. */
  total: number;
  error: string | null;
  seconds: number;
}

export async function runChangeEval(options: ChangeEvalOptions, agents: Record<ProviderId, AgentPort>, log: (line: string) => void = console.log) {
  if (!options.cases.length) throw new Error(`Nenhum caso com a segunda reunião em ${options.changes}. Veja docs/evals/README.md.`);
  const runs: ChangeRun[] = [];
  for (const agent of options.agents) {
    // Um caso não depende do outro, e quase todo o tempo é espera pelo provedor.
    const cases = options.cases.map(async (caso) => {
      const done: ChangeRun[] = [];
      for (let n = 1; n <= options.vezes && !options.signal.aborted; n++) {
        log(`${agent} · ${caso}: mudança ${n} de ${options.vezes}…`);
        done.push(await runCase({ ...options, agent }, agents, caso, n));
      }
      return done;
    });
    runs.push(...(await Promise.all(cases)).flat());
  }
  const { report, passed } = changeReport(options, runs);
  mkdirSync(options.reports, { recursive: true });
  const path = join(options.reports, `${options.date}-mudanca.md`);
  writeFileSync(path, report);
  return { path, report, runs, passed };
}

async function runCase(options: ChangeEvalOptions & StageOptions, agents: Record<ProviderId, AgentPort>, caso: string, n: number): Promise<ChangeRun> {
  const started = Date.now();
  const run: ChangeRun = { agent: options.agent, caso, n, score: null, change: null, total: 0, error: null, seconds: 0 };
  const tmp = mkdtempSync(join(tmpdir(), 'lintel-eval-'));
  const db = openDatabase(':memory:');
  const artifacts = { files: new FsArtifactFiles() };
  try {
    const project = join(tmp, 'projeto');
    await createProject(project, join(options.dataset, caso), 'arquitetura');
    const repo = new GitRepo(project);
    const source = readFileSync(join(options.requirements, `${caso}.yaml`), 'utf8');
    const approved = readRequirements(source).requirements;
    if (!approved) throw new Error('Os requisitos aprovados do caso não podem ser lidos.');
    run.total = approved.functional.length + approved.nonFunctional.length + approved.rules.length;
    mkdirSync(join(project, 'requisitos'), { recursive: true });
    writeFileSync(join(project, REQUIREMENTS_FILES.source), source);
    await refreshRequirements(artifacts, project);
    await repo.commitAll('eval: requisitos aprovados');

    const second = secondMeeting(readFileSync(join(options.changes, `${caso}.yaml`), 'utf8'));
    const dir = join(project, MEETINGS_FOLDER, second.meeting);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, transcriptFiles.json), second.json);
    writeFileSync(join(dir, transcriptFiles.markdown), transcriptMarkdown(second.meeting, readTranscriptJson(second.json)!));
    await repo.commitAll('eval: segunda reunião');
    db.prepare('INSERT INTO projects (id, name, dir, created_at) VALUES (?, ?, ?, ?)').run(PROJECT_ID, 'Eval', project, options.date);

    await runStage(workflowDeps(options, agents, db, project), options, 'requisitos', REQUEST);
    const written = join(project, REQUIREMENTS_FILES.source);
    const { requirements, error } = readRequirements(readFileSync(written, 'utf8'));
    if (!requirements) throw new Error(error ?? 'O requisitos.yaml não pôde ser lido.');
    const { problems } = await refreshRequirements(artifacts, project);
    run.change = compareRequirements(approved, requirements, await artifacts.files.meetingSegments(project));
    run.score = scoreChange(second, run.change, problems);
    const documents = join(options.reports, `${options.date}-mudanca`);
    mkdirSync(documents, { recursive: true });
    copyFileSync(written, join(documents, `${options.agent}-${caso}-${n}.yaml`));
  } catch (error) {
    run.error = error instanceof Error ? error.message : String(error);
  } finally {
    db.close();
    rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
  run.seconds = (Date.now() - started) / 1000;
  return run;
}

function changeReport(options: ChangeEvalOptions, runs: ChangeRun[]): { report: string; passed: boolean } {
  const lines = [
    '# Eval: mudança de requisito',
    '',
    `Gerado por \`npm run eval -- --etapa mudanca --agente ${options.agents.join(',')} --vezes ${options.vezes}\` em ${options.date}.`,
    `Modelo: ${options.model ?? 'o padrão do CLI de cada agente'}. Sem juiz: tudo é conferido por código.`,
    '',
    '## Resultado',
    '',
    '| Agente | Caso | Execução | Itens aprovados | Mudanças certas | Mudou sem pedir | Problemas na checagem | Tempo |',
    '|---|---|---|---|---|---|---|---|',
  ];
  for (const run of runs) {
    const s = run.score;
    const cells = s ? [run.total, `${s.results.filter((r) => !r.faults.length).length} de ${s.results.length}`, s.extra.join(', ') || '0', s.problems.length] : ['–', '**erro**', '–', '–'];
    lines.push(`| ${[run.agent, run.caso, run.n, ...cells, `${Math.round(run.seconds)} s`].join(' | ')} |`);
  }
  lines.push('');
  let passed = runs.length > 0;
  for (const agent of options.agents) {
    const own = runs.filter((r) => r.agent === agent);
    const good = own.filter((r) => r.score && clean(r.score)).length;
    const ok = own.length > 0 && good === own.length;
    passed &&= ok;
    lines.push(`**${agent}:** ${good} de ${own.length} execuções sem nenhum erro. ${ok ? 'Passa.' : '**Não passa.**'}`);
  }
  lines.push(
    '',
    'Uma execução só passa se cada mudança pedida saiu no ID certo, diz o que foi decidido e cita a fala que pediu (ou a vizinha imediata), e se nenhum outro item mudou.',
    '',
    '## Item por item',
  );
  for (const run of runs) {
    lines.push('', `### ${run.agent} · ${run.caso}, execução ${run.n}`, '');
    if (run.error) lines.push(`- Erro: ${run.error.replace(/\s+/g, ' ')}`);
    for (const { expected, id, faults } of run.score?.results ?? [])
      lines.push(`- ${faults.length ? `**${faults.join('; ')}**` : 'certo'}: ${expected.kind} ${id ?? ''}${after(run, id)}`);
    for (const id of run.score?.extra ?? []) lines.push(`- **mudou sem pedir**: ${id}${after(run, id)}`);
    for (const item of run.change?.items ?? [])
      if (!run.score?.results.some((r) => r.id === item.id) && !run.score?.extra.includes(item.id)) lines.push(`- mudou junto, aceito: ${item.id}${after(run, item.id)}`);
    for (const problem of run.score?.problems ?? []) lines.push(`- Checagem: ${problem}`);
    for (const other of run.change?.others ?? []) lines.push(`- Fora dos itens: ${other}`);
  }
  return { report: `${lines.join('\n')}\n`, passed };
}

function after(run: ChangeRun, id: string | null): string {
  const item = run.change?.items.find((i) => i.id === id);
  return item ? ` → ${item.after?.text ?? `saiu: ${item.reason}`}${item.speech ? ` (${item.speech.time})` : ''}` : '';
}

export function changeCases(changes: string, cases: readonly string[]): string[] {
  return cases.filter((caso) => existsSync(join(changes, `${caso}.yaml`)));
}

function clock(ms: number): string {
  const s = Math.floor(ms / 1000);
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function seconds(time: string): number {
  return time.split(':').reduce((total, part) => total * 60 + Number(part), 0);
}
