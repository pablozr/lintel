// O eval das etapas de agente (ADR-0014, `docs/evals/README.md`): para cada caso de `evals/dataset/`,
// monta um projeto temporário com a transcrição de referência, roda a etapa com o agente de verdade
// (a mesma fila, skills, volta de revisão e checagens do app), pede a outro agente que julgue o
// documento contra o gabarito e grava o relatório em `evals/reports/`. Roda fora do Electron, por
// `scripts/eval.mjs`; gasta assinatura, por isso não entra no CI.
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parse } from 'yaml';
import { CONSENT_VERSION, PROVIDERS, type ProviderId, type WorkflowSettings } from '../src/shared/contracts';
import { FsArtifactFiles, refreshRequirements } from '../src/main/modules/artifacts';
import { MEETINGS_FOLDER, quotableSegments, readTranscriptJson, transcriptFiles, transcriptMarkdown } from '../src/main/modules/meetings';
import {
  ClaudeAgent,
  CodexAgent,
  GitWorkspace,
  OpencodeAgent,
  runAgent,
  sendMessage,
  SkillFiles,
  SqliteChatStore,
  type AgentPort,
  type WorkflowDeps,
} from '../src/main/modules/workflow';
import { openDatabase } from '../src/main/platform/db';
import { GitRepo } from '../src/main/platform/git';
import { EVAL_STAGES, judgeItems, parseChecklist, type EvalStage, type StageChecklist } from './lib/checklist';
import { JUDGE_FILES, judgeRequest, readVerdicts } from './lib/judge';
import { reportMarkdown, type CaseResult, type RunResult } from './lib/report';
import { ataSourceProblems, requirementsCheck, scoreRun, summarize, type DocumentCheck } from './lib/score';

export interface EvalOptions {
  /** A raiz do repositório: de lá vêm as skills do app e a do juiz. */
  root: string;
  dataset: string;
  reports: string;
  stage: EvalStage;
  /** Os agentes avaliados, um depois do outro, no mesmo relatório. */
  agents: ProviderId[];
  /** Quem julga; null para o padrão de cada agente (`defaultJudge`). */
  judge: ProviderId | null;
  vezes: number;
  /** Só estes casos; null para todos. */
  cases: string[] | null;
  model: string | null;
  /** O modelo do juiz; null para o padrão do CLI dele. */
  judgeModel: string | null;
  /** AAAA-MM-DD, no nome do relatório. */
  date: string;
  signal: AbortSignal;
}

/** As opções de uma rodada: o agente avaliado e o juiz dele. */
type RunOptions = EvalOptions & { agent: ProviderId; judgeId: ProviderId };

/** O juiz não é o avaliado (ADR-0014): o Codex julga o Claude, e o Claude julga os outros. */
export function defaultJudge(agent: ProviderId): ProviderId {
  return agent === 'claude' ? 'codex' : 'claude';
}

/** O pedido que a pessoa faria no chat de cada etapa (as sugestões do app). */
const REQUESTS: Record<EvalStage, string> = {
  ata: 'Gere a ata da última reunião',
  requisitos: 'Gere os requisitos a partir da ata',
};

/** Reunião sem `reuniao` no `meta.yaml` do caso ganha este id. */
const DEFAULT_MEETING = '2026-01-05-1000';
const PROJECT_ID = 'eval';
/** O arquivo que lacra um dataset, como o `evals/reserva/`. */
export const SEALED_MARK = 'LACRADO.md';

export async function runEval(options: EvalOptions, agents: Record<ProviderId, AgentPort>, log: (line: string) => void = console.log) {
  const names = listCases(options.dataset).filter((c) => !options.cases || options.cases.includes(c));
  if (!names.length) throw new Error(`Nenhum caso em ${options.dataset}. Veja docs/evals/README.md.`);
  const checklists = new Map<string, StageChecklist>();
  for (const caso of names) {
    const checklist = parseChecklist(readFileSync(join(options.dataset, caso, 'checklist.yaml'), 'utf8'))[options.stage];
    if (checklist) checklists.set(caso, checklist);
    else log(`${caso}: sem gabarito de ${options.stage} no checklist.yaml, fica fora.`);
  }

  // Caso de reserva mostra só o número: nem o documento nem o que faltou nele (docs/evals/README.md, "Sem overfitting").
  const sealed = existsSync(join(options.dataset, SEALED_MARK));
  const name = `${options.date}-${options.stage}${sealed ? '-reserva' : ''}`;
  const documents = join(options.reports, name);
  if (!sealed) rmSync(documents, { recursive: true, force: true });
  const cases: CaseResult[] = [];
  for (const agent of options.agents)
    for (const [caso, checklist] of checklists) {
      const run: RunOptions = { ...options, agent, judgeId: options.judge ?? defaultJudge(agent) };
      const notas: string[] = [];
      const runs: RunResult[] = [];
      for (let n = 1; n <= options.vezes; n++) {
        if (options.signal.aborted) break;
        log(`${agent} · ${caso}: execução ${n} de ${options.vezes}…`);
        const started = Date.now();
        try {
          const { document, ...result } = await runCase(run, agents, join(options.dataset, caso), checklist, notas);
          // O documento fica ao lado do relatório, para conferir as notas do juiz à mão.
          if (!sealed) {
            mkdirSync(documents, { recursive: true });
            writeFileSync(join(documents, `${agent}-${caso}-${n}.md`), document);
          }
          runs.push({ n, ...result, erro: null, segundos: (Date.now() - started) / 1000 });
        } catch (error) {
          runs.push({ n, score: null, judged: [], erro: error instanceof Error ? error.message : String(error), segundos: (Date.now() - started) / 1000 });
        }
      }
      const summary = summarize(runs.flatMap((r) => (r.score ? [r.score] : [])));
      cases.push({ agente: agent, juiz: run.judgeId, caso, runs, summary, notas: [...new Set(notas)] });
    }

  const report = reportMarkdown({
    date: options.date,
    stage: options.stage,
    agents: options.agents,
    model: options.model,
    judgeModel: options.judgeModel,
    vezes: options.vezes,
    sealed,
    cases,
  });
  mkdirSync(options.reports, { recursive: true });
  const path = join(options.reports, `${name}.md`);
  writeFileSync(path, report);
  return { path, report, cases };
}

/** Uma execução de um caso: projeto novo, etapa, checagem e juiz. */
async function runCase(options: RunOptions, agents: Record<ProviderId, AgentPort>, caseDir: string, checklist: StageChecklist, notas: string[]) {
  const tmp = mkdtempSync(join(tmpdir(), 'lintel-eval-'));
  const db = openDatabase(':memory:');
  try {
    const project = join(tmp, 'projeto');
    const meeting = await createProject(project, caseDir, options.stage);
    db.prepare('INSERT INTO projects (id, name, dir, created_at) VALUES (?, ?, ?, ?)').run(PROJECT_ID, 'Eval', project, options.date);
    const workflow = workflowDeps(options, agents, db, project);

    if (options.stage === 'requisitos' && !existsSync(join(caseDir, 'ata-ref.md'))) {
      notas.push('sem `ata-ref.md`, a ata foi gerada pelo mesmo agente antes dos requisitos.');
      await runStage(workflow, options, 'ata');
    }
    await runStage(workflow, options, options.stage);

    const { document, check } = await readOutput(project, meeting, options.stage);
    const items = judgeItems(options.stage, checklist);
    const raw = await judge(options, agents[options.judgeId], join(tmp, 'juiz'), document, items);
    const judged = readVerdicts(raw, items, document);
    return { score: scoreRun(judged, check), judged, document };
  } finally {
    db.close();
    rmSync(tmp, { recursive: true, force: true });
  }
}

/** O projeto do caso, com a transcrição de referência no lugar da do Whisper. Devolve o id da reunião. */
async function createProject(project: string, caseDir: string, stage: EvalStage): Promise<string> {
  const meta = existsSync(join(caseDir, 'meta.yaml')) ? (parse(readFileSync(join(caseDir, 'meta.yaml'), 'utf8')) as Record<string, unknown> | null) : null;
  const meeting = typeof meta?.['reuniao'] === 'string' ? meta['reuniao'] : DEFAULT_MEETING;
  const reference = join(caseDir, 'transcricao-ref.json');
  if (!existsSync(reference)) throw new Error('O caso não tem transcricao-ref.json.');
  const json = readFileSync(reference, 'utf8');
  const transcript = readTranscriptJson(json);
  if (!transcript) throw new Error('O transcricao-ref.json não é uma transcrição do Lintel.');

  const meetingDir = join(project, MEETINGS_FOLDER, meeting);
  mkdirSync(meetingDir, { recursive: true });
  writeFileSync(join(meetingDir, transcriptFiles.json), json);
  writeFileSync(join(meetingDir, transcriptFiles.markdown), transcriptMarkdown(meeting, transcript));
  if (existsSync(join(caseDir, 'notas.md'))) copyFileSync(join(caseDir, 'notas.md'), join(meetingDir, 'notas.md'));
  if (stage === 'requisitos' && existsSync(join(caseDir, 'ata-ref.md'))) {
    mkdirSync(join(project, 'ata'), { recursive: true });
    copyFileSync(join(caseDir, 'ata-ref.md'), join(project, 'ata', `${meeting}.md`));
  }
  writeFileSync(join(project, 'projeto.yaml'), `id: ${PROJECT_ID}\nnome: Eval\n`);
  const repo = new GitRepo(project);
  await repo.init();
  await repo.commitAll('eval: caso');
  return meeting;
}

/** As dependências do workflow como o container monta, com a fila na memória e o aviso de dados aceito. */
function workflowDeps(options: RunOptions, agents: Record<ProviderId, AgentPort>, db: ReturnType<typeof openDatabase>, project: string) {
  const queue: string[] = [];
  const artifacts = { files: new FsArtifactFiles() };
  const accepted = { acceptedAt: new Date().toISOString(), version: CONSENT_VERSION };
  let settings: WorkflowSettings = { defaultProvider: options.agent, stageProviders: {} };
  const deps: WorkflowDeps = {
    agents,
    chat: new SqliteChatStore(db),
    workspace: new GitWorkspace(),
    projectDir: () => project,
    skills: new SkillFiles(join(options.root, 'src', 'main', 'modules', 'workflow', 'skills')),
    prefs: {
      get: () => settings,
      set: (next) => (settings = next),
      // Rodar o eval é aceitar mandar a transcrição do dataset ao provedor.
      consents: () => ({ claude: accepted, codex: accepted, opencode: accepted }),
      acceptConsent: () => undefined,
    },
    queue: { enqueue: (runId) => (queue.push(runId), runId), cancel: async () => undefined },
    checks: {
      afterRun: (stage, dir) =>
        stage === 'requisitos' ? refreshRequirements(artifacts, dir) : Promise.resolve({ written: [], problems: [], reviewFindings: null }),
    },
    emit: () => undefined,
    clock: { now: () => new Date().toISOString() },
  };
  return { deps, pending: queue };
}

/** Manda o pedido da etapa e roda a fila até esvaziar, com a volta de revisão. Execução com erro lança. */
async function runStage({ deps, pending }: ReturnType<typeof workflowDeps>, options: RunOptions, stage: EvalStage): Promise<void> {
  sendMessage(deps, { projectId: PROJECT_ID, stage, text: REQUESTS[stage], provider: options.agent, skill: stage, model: options.model });
  for (let runId = pending.shift(); runId; runId = pending.shift()) {
    await runAgent(deps, runId, { checkpoint: null, save: () => undefined, signal: options.signal });
    const run = deps.chat.getRun(runId);
    if (options.signal.aborted) throw new Error('Interrompido.');
    if (run?.state === 'erro') throw new Error(`${stage} (${run.skill}): ${run.error ?? 'erro sem mensagem'}`);
  }
}

/** O documento que o juiz lê e o que a checagem determinística achou nele. */
async function readOutput(project: string, meeting: string, stage: EvalStage): Promise<{ document: string; check: DocumentCheck }> {
  if (stage === 'ata') {
    const path = join(project, 'ata', `${meeting}.md`);
    if (!existsSync(path)) throw new Error(`O agente não escreveu ata/${meeting}.md.`);
    const document = readFileSync(path, 'utf8');
    const segments = quotableSegments(readFileSync(join(project, MEETINGS_FOLDER, meeting, transcriptFiles.json), 'utf8')) ?? [];
    return { document, check: { sourceProblems: ataSourceProblems(document, new Set(segments.map((s) => s.clock))), format: null } };
  }
  const { problems } = await refreshRequirements({ files: new FsArtifactFiles() }, project);
  const yamlPath = join(project, 'requisitos', 'requisitos.yaml');
  const mdPath = join(project, 'requisitos', 'requisitos.md');
  if (!existsSync(yamlPath)) throw new Error('O agente não escreveu requisitos/requisitos.yaml.');
  const document = existsSync(mdPath) ? readFileSync(mdPath, 'utf8') : readFileSync(yamlPath, 'utf8');
  return { document, check: requirementsCheck(readFileSync(yamlPath, 'utf8'), problems) };
}

/** Roda o juiz numa pasta só dele, sem a transcrição nem a conversa da geração. Devolve o JSON das notas. */
async function judge(options: EvalOptions, agent: AgentPort, dir: string, document: string, items: ReturnType<typeof judgeItems>): Promise<string> {
  const skill = new SkillFiles(join(options.root, 'evals')).get('juiz');
  if (!skill) throw new Error('Falta evals/juiz/SKILL.md.');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, JUDGE_FILES.document), document);
  writeFileSync(join(dir, JUDGE_FILES.items), JSON.stringify(items.map(({ id, kind, texto }) => ({ id, tipo: kind, texto })), null, 2));
  // O Codex recusa trabalhar fora de um repositório git.
  await new GitRepo(dir).init();
  let text = '';
  const events = agent.run({
    cwd: dir,
    prompt: judgeRequest(),
    skill,
    scope: [JUDGE_FILES.verdicts],
    resume: null,
    loadSkill: true,
    model: options.judgeModel,
    effort: null,
    signal: options.signal,
  });
  for await (const event of events) {
    if (event.type === 'texto') text += event.text;
    else if (event.type === 'erro') throw new Error(`Juiz (${agent.provider}): ${event.message}`);
  }
  const file = join(dir, JUDGE_FILES.verdicts);
  return existsSync(file) ? readFileSync(file, 'utf8') : text;
}

function listCases(dataset: string): string[] {
  if (!existsSync(dataset)) return [];
  return readdirSync(dataset, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && existsSync(join(dataset, entry.name, 'checklist.yaml')))
    .map((entry) => entry.name)
    .sort();
}

const USAGE = `Uso: npm run eval -- --etapa <ata|requisitos> [opções]
  --agente <claude,codex,opencode>   quem gera o documento; vários, separados por vírgula (padrão: claude)
  --juiz <claude|codex|opencode>     quem julga (padrão: codex para o claude, claude para os outros)
  --vezes <n>                        execuções por caso (padrão: 3)
  --casos <a,b>                      só estes casos
  --modelo <id>                      modelo do agente avaliado (padrão: o do CLI)
  --modelo-juiz <id>                 modelo do juiz (padrão: o do CLI)
  --reserva                          os casos lacrados de evals/reserva: o relatório traz só os números
  --dataset <pasta>                  padrão: evals/dataset
  --saida <pasta>                    padrão: evals/reports`;

/** A linha de comando, chamada por `scripts/eval.mjs`. Devolve o código de saída. */
export async function main(argv: string[], root: string): Promise<number> {
  const args = [...argv];
  const flag = (name: string) => {
    const i = args.indexOf(name);
    return i === -1 ? null : (args.splice(i, 2)[1] ?? null);
  };
  const stage = flag('--etapa');
  const providers = PROVIDERS.map((p) => p.id);
  const evaluated = (flag('--agente') ?? 'claude').split(',').map((a) => a.trim()).filter(Boolean) as ProviderId[];
  const judgeFlag = flag('--juiz') as ProviderId | null;
  const vezes = Number(flag('--vezes') ?? 3);
  const cases = flag('--casos')?.split(',').map((c) => c.trim()).filter(Boolean) ?? null;
  const model = flag('--modelo');
  const judgeModel = flag('--modelo-juiz');
  const reserva = args.includes('--reserva');
  const dataset = flag('--dataset') ?? join(root, 'evals', reserva ? 'reserva' : 'dataset');
  const reports = flag('--saida') ?? join(root, 'evals', 'reports');

  if (stage === 'transcricao') {
    console.error('O eval de transcrição (WER, falante, DER) ainda não está no `npm run eval`: meça o Whisper com `npm run bench:pipeline`.');
    return 1;
  }
  const valid =
    !!stage &&
    (EVAL_STAGES as readonly string[]).includes(stage) &&
    evaluated.length > 0 &&
    evaluated.every((a) => providers.includes(a)) &&
    (!judgeFlag || providers.includes(judgeFlag)) &&
    vezes >= 1;
  if (!valid) {
    console.error(USAGE);
    return 1;
  }
  if (judgeFlag && evaluated.includes(judgeFlag))
    console.warn(`Aviso: ${judgeFlag} julga a si mesmo. O juiz roda numa sessão nova, mas o ideal é outro agente (ADR-0014).`);

  const controller = new AbortController();
  process.once('SIGINT', () => {
    console.error('Interrompendo; o relatório sai com o que já rodou.');
    controller.abort('cancelar');
  });
  const agents: Record<ProviderId, AgentPort> = { claude: new ClaudeAgent(), codex: new CodexAgent(), opencode: new OpencodeAgent() };
  for (const id of new Set([...evaluated, ...evaluated.map((a) => judgeFlag ?? defaultJudge(a))])) {
    const login = await agents[id].checkLogin();
    if (!login.installed || !login.loggedIn) {
      console.error(`${id}: ${login.detail || 'não instalado ou sem login'}. Entre no CLI antes de rodar o eval.`);
      return 1;
    }
  }

  const { path, cases: results } = await runEval(
    {
      root,
      dataset,
      reports,
      stage: stage as EvalStage,
      agents: [...new Set(evaluated)],
      judge: judgeFlag,
      vezes: Math.floor(vezes),
      cases,
      model,
      judgeModel,
      date: new Date().toLocaleDateString('sv-SE'),
      signal: controller.signal,
    },
    agents,
  );
  console.log(`Relatório em ${path}`);
  return results.length && results.every((c) => c.summary.passa && c.runs.every((r) => !r.erro)) ? 0 : 2;
}
