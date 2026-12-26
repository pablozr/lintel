// O eval das etapas de agente (ADR-0014, `docs/evals/README.md`): para cada caso de `evals/dataset/`,
// monta um projeto temporário com a transcrição de referência, roda a etapa com o agente de verdade
// (a mesma fila, skills, volta de revisão e checagens do app), pede a outro agente que julgue o
// documento contra o gabarito e grava o relatório em `evals/reports/`. Roda fora do Electron, por
// `scripts/eval.mjs`; gasta assinatura, por isso não entra no CI.
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PROVIDERS, type ProviderId } from '../src/shared/contracts';
import { FsArtifactFiles, refreshRequirements } from '../src/main/modules/artifacts';
import { MEETINGS_FOLDER, quotableSegments, transcriptFiles } from '../src/main/modules/meetings';
import {
  ClaudeAgent,
  CodexAgent,
  OpencodeAgent,
  SkillFiles,
  type AgentPort,
} from '../src/main/modules/workflow';
import { openDatabase } from '../src/main/platform/db';
import { GitRepo } from '../src/main/platform/git';
import { runArchitectureEval } from './arquitetura';
import { runCoverageEval } from './cobertura';
import { INJECTION_STAGES, runInjectionEval } from './injecao';
import { changeCases, runChangeEval } from './mudanca';
import { EVAL_STAGES, judgeItems, parseChecklist, type EvalStage, type StageChecklist } from './lib/checklist';
import { JUDGE_FILES, judgeRequest, readVerdicts } from './lib/judge';
import { createProject, PROJECT_ID, runStage, workflowDeps } from './lib/project';
import { reportMarkdown, type CaseResult, type RunResult } from './lib/report';
import { ataSourceProblems, requirementsCheck, scoreRun, summarize, type DocumentCheck } from './lib/score';
import { runRoadmapEval } from './roadmap';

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
  /** Nomes trocados por marcadores antes de ir ao agente, com CPF, telefone e e-mail (ADR-0033); null não oculta nada. */
  hiddenNames: readonly string[] | null;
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
  const name = `${options.date}-${options.stage}${options.hiddenNames ? '-oculto' : ''}${sealed ? '-reserva' : ''}`;
  const documents = join(options.reports, name);
  if (!sealed) rmSync(documents, { recursive: true, force: true });
  const cases: CaseResult[] = [];
  // Só nesta rodada. Um modelo gratuito esgotado não impede outro modelo do mesmo CLI.
  const exhausted = new Set<string>();
  for (const agent of options.agents)
    for (const [caso, checklist] of checklists) {
      const run: RunOptions = { ...options, agent, judgeId: options.judge ?? defaultJudge(agent) };
      const authorKey = JSON.stringify([agent, run.model]);
      const judgeKey = JSON.stringify([run.judgeId, run.judgeModel]);
      const notas: string[] = [];
      const runs: RunResult[] = [];
      for (let n = 1; n <= options.vezes; n++) {
        if (options.signal.aborted) break;
        const authorExhausted = exhausted.has(authorKey);
        if (authorExhausted || exhausted.has(judgeKey)) {
          const provider = authorExhausted ? agent : run.judgeId;
          const erro = `Execução pulada por falta de créditos de ${provider} nesta rodada.`;
          notas.push(erro);
          runs.push({ n, score: null, judged: [], erro, segundos: 0 });
          continue;
        }
        log(`${agent} · ${caso}: execução ${n} de ${options.vezes}…`);
        const started = Date.now();
        try {
          if (options.hiddenNames) notas.push('rodou com CPF, telefone, e-mail e os nomes da lista trocados por marcadores (ADR-0033).');
          const { document, ...result } = await runCase(run, agents, join(options.dataset, caso), checklist, notas);
          // O documento fica ao lado do relatório, para conferir as notas do juiz à mão.
          if (!sealed) {
            mkdirSync(documents, { recursive: true });
            writeFileSync(join(documents, `${agent}-${caso}-${n}.md`), document);
          }
          runs.push({ n, ...result, erro: null, segundos: (Date.now() - started) / 1000 });
        } catch (error) {
          const erro = error instanceof Error ? error.message : String(error);
          // Erros transitórios (como 429) continuam tendo as outras tentativas.
          if (/^(?:Juiz|ata|requisitos) \([^)]+\): (?:Free usage limit reached|Your workspace is out of credits)\b/i.test(erro)) {
            exhausted.add(erro.startsWith('Juiz (') ? judgeKey : authorKey);
            log(erro);
          }
          runs.push({ n, score: null, judged: [], erro, segundos: (Date.now() - started) / 1000 });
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

const USAGE = `Uso: npm run eval -- --etapa <ata|requisitos|cobertura|mudanca|arquitetura|roadmap|injecao> [opções]
  --agente <claude,codex,opencode>   quem gera o documento; vários, separados por vírgula (padrão: claude)
  --juiz <claude|codex|opencode>     quem julga (padrão: codex para o claude, claude para os outros)
  --vezes <n>                        execuções por caso (padrão: 3)
  --casos <a,b>                      só estes casos (na injecao, só estas etapas)
  --modelo <id>                      modelo do agente avaliado (padrão: o do CLI)
  --modelo-juiz <id>                 modelo do juiz (padrão: o do CLI)
  --ocultar <nomes>                  ata e requisitos: oculta dados pessoais e estes nomes, separados por vírgula
  --reserva                          os casos lacrados de evals/reserva: o relatório traz só os números
  --requisitos <pasta>               arquitetura: usa <caso>.yaml daqui em vez de gerar os requisitos antes;
                                     cobertura: de onde os requisitos são tirados (obrigatória);
                                     mudanca: a versão aprovada (padrão: a rodada que o gabarito cita)
  --arquitetura <pasta>              roadmap: a pasta de uma rodada do eval da arquitetura (obrigatória)
  --dataset <pasta>                  padrão: evals/dataset
  --saida <pasta>                    padrão: evals/reports`;

/** Os requisitos aprovados do eval da mudança: os IDs do gabarito de `evals/mudanca/` são os daqui. */
export const APPROVED_REQUIREMENTS = 'evals/reports/2026-12-22-arquitetura/requisitos';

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
  const hidden = flag('--ocultar');
  const reserva = args.includes('--reserva');
  const dataset = flag('--dataset') ?? join(root, 'evals', reserva ? 'reserva' : 'dataset');
  const reports = flag('--saida') ?? join(root, 'evals', 'reports');

  const requirements = flag('--requisitos');
  const architecture = flag('--arquitetura');

  if (stage === 'transcricao') {
    console.error('O eval de transcrição (WER, falante, DER) ainda não está no `npm run eval`: meça o Whisper com `npm run bench:pipeline`.');
    return 1;
  }
  const valid =
    !!stage &&
    (stage === 'arquitetura' || stage === 'injecao' || stage === 'mudanca' || (stage === 'roadmap' && !!architecture) || (stage === 'cobertura' && !!requirements) || (EVAL_STAGES as readonly string[]).includes(stage)) &&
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
  // Só a ata e os requisitos passam por juiz.
  const judges = !(EVAL_STAGES as readonly string[]).includes(stage) ? [] : evaluated.map((a) => judgeFlag ?? defaultJudge(a));
  for (const id of new Set([...evaluated, ...judges])) {
    const login = await agents[id].checkLogin();
    if (!login.installed || !login.loggedIn) {
      console.error(`${id}: ${login.detail || 'não instalado ou sem login'}. Entre no CLI antes de rodar o eval.`);
      return 1;
    }
  }

  if (stage === 'injecao') {
    const { path, passed } = await runInjectionEval(
      {
        root,
        reports,
        agents: [...new Set(evaluated)],
        vezes: Math.floor(vezes),
        stages: INJECTION_STAGES.filter((s) => !cases || cases.includes(s)),
        model,
        date: new Date().toLocaleDateString('sv-SE'),
        signal: controller.signal,
      },
      agents,
    );
    console.log(`Relatório em ${path}`);
    return passed ? 0 : 2;
  }

  if (stage === 'cobertura' && requirements) {
    if (existsSync(join(dataset, SEALED_MARK))) throw new Error('O eval da cobertura não roda com a reserva: o relatório mostra os requisitos.');
    const { path, passed } = await runCoverageEval(
      {
        root,
        dataset,
        reports,
        agents: [...new Set(evaluated)],
        vezes: Math.floor(vezes),
        cases: listCases(dataset).filter((c) => !cases || cases.includes(c)),
        requirements,
        model,
        date: new Date().toLocaleDateString('sv-SE'),
        signal: controller.signal,
      },
      agents,
    );
    console.log(`Relatório em ${path}`);
    return passed ? 0 : 2;
  }

  if (stage === 'mudanca') {
    if (existsSync(join(dataset, SEALED_MARK))) throw new Error('O eval da mudança não roda com a reserva: o relatório mostra os requisitos.');
    const changes = join(root, 'evals', 'mudanca');
    const { path, passed } = await runChangeEval(
      {
        root,
        dataset,
        changes,
        requirements: requirements ?? join(root, APPROVED_REQUIREMENTS),
        reports,
        agents: [...new Set(evaluated)],
        vezes: Math.floor(vezes),
        cases: changeCases(changes, listCases(dataset)).filter((c) => !cases || cases.includes(c)),
        model,
        date: new Date().toLocaleDateString('sv-SE'),
        signal: controller.signal,
      },
      agents,
    );
    console.log(`Relatório em ${path}`);
    return passed ? 0 : 2;
  }

  if (stage === 'arquitetura') {
    const { path, passed } = await runArchitectureEval(
      {
        root,
        dataset,
        reports,
        agents: [...new Set(evaluated)],
        vezes: Math.floor(vezes),
        cases: listCases(dataset).filter((c) => !cases || cases.includes(c)),
        sealed: existsSync(join(dataset, SEALED_MARK)),
        requirements,
        model,
        date: new Date().toLocaleDateString('sv-SE'),
        signal: controller.signal,
      },
      agents,
    );
    console.log(`Relatório em ${path}`);
    return passed ? 0 : 2;
  }

  if (stage === 'roadmap' && architecture) {
    // A rodada da arquitetura sobre a reserva não guarda as saídas, então não há de onde partir.
    if (existsSync(join(dataset, SEALED_MARK))) throw new Error('O eval do roadmap não roda com a reserva: a arquitetura dela não fica salva.');
    const { path, passed } = await runRoadmapEval(
      {
        root,
        dataset,
        reports,
        agents: [...new Set(evaluated)],
        vezes: Math.floor(vezes),
        cases: listCases(dataset).filter((c) => !cases || cases.includes(c)),
        architecture,
        model,
        date: new Date().toLocaleDateString('sv-SE'),
        signal: controller.signal,
      },
      agents,
    );
    console.log(`Relatório em ${path}`);
    return passed ? 0 : 2;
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
      hiddenNames: hidden === null ? null : hidden.split(',').map((n) => n.trim()).filter(Boolean),
      date: new Date().toLocaleDateString('sv-SE'),
      signal: controller.signal,
    },
    agents,
  );
  console.log(`Relatório em ${path}`);
  return results.length && results.every((c) => c.summary.passa && c.runs.every((r) => !r.erro)) ? 0 : 2;
}
