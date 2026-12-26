// O eval das etapas de agente (ADR-0014, `docs/evals/README.md`): para cada caso de `evals/dataset/`,
// monta um projeto temporário com a transcrição de referência, roda a etapa com o agente de verdade
// (a mesma fila, skills, volta de revisão e checagens do app), pede a outro agente que julgue o
// documento contra o gabarito e grava o relatório em `evals/reports/`. Roda fora do Electron, por
// `scripts/eval.mjs`; gasta assinatura, por isso não entra no CI.
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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
import { Redactor } from '../src/main/modules/workflow/domain/redaction';
import { GitRepo } from '../src/main/platform/git';
import { runArchitectureEval } from './arquitetura';
import { runCoverageEval } from './cobertura';
import { INJECTION_STAGES, runInjectionEval } from './injecao';
import { changeCases, runChangeEval } from './mudanca';
import { EVAL_STAGES, judgeItems, parseChecklist, type EvalStage, type StageChecklist } from './lib/checklist';
import { JUDGE_FILES, judgeRequest, readVerdicts } from './lib/judge';
import { PROJECT_ID, runStage } from './lib/project';
import { reportMarkdown, type CaseResult, type RunResult } from './lib/report';
import { ataSourceProblems, requirementsCheck, scoreRun, summarize, type DocumentCheck } from './lib/score';
import { saveReport, withProject, type EvalOptions as CommonOptions } from './rodadas';
import { runRoadmapEval } from './roadmap';

export interface EvalOptions extends CommonOptions {
  dataset: string;
  stage: EvalStage;
  /** Quem julga; null para o padrão de cada agente (`defaultJudge`). */
  judge: ProviderId | null;
  /** Só estes casos; null para todos. */
  cases: string[] | null;
  /** O modelo do juiz; null para o padrão do CLI dele. */
  judgeModel: string | null;
  /** Nomes trocados por marcadores antes de ir ao agente, com CPF, telefone e e-mail (ADR-0033); null não oculta nada. */
  hiddenNames: readonly string[] | null;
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
  if (!Number.isSafeInteger(options.vezes) || options.vezes < 1) throw new Error('Número de execuções inválido.');
  const redactor = options.hiddenNames ? new Redactor(options.hiddenNames) : null;
  const mask = (text: string) => redactor?.mask(text) ?? text;
  const names = listCases(options.dataset).filter((c) => !options.cases || options.cases.includes(c));
  if (!names.length) throw new Error(`Nenhum caso em ${options.dataset}. Veja docs/evals/README.md.`);
  const checklists = new Map<string, StageChecklist>();
  for (const caso of names) {
    let checklist: StageChecklist | undefined;
    try {
      checklist = parseChecklist(readFileSync(join(options.dataset, caso, 'checklist.yaml'), 'utf8'))[options.stage];
    } catch (error) {
      if (redactor) throw new Error(`Falha ao ler o checklist de ${mask(caso)}.`, { cause: error });
      throw error;
    }
    if (checklist) checklists.set(caso, checklist);
    else log(`${mask(caso)}: sem gabarito de ${options.stage} no checklist.yaml, fica fora.`);
  }

  if (!checklists.size) throw new Error('Nenhum caso com gabarito para esta etapa.');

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
      const label = mask(caso);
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
        log(`${agent} · ${label}: execução ${n} de ${options.vezes}…`);
        const started = Date.now();
        try {
          if (options.hiddenNames) notas.push('rodou com CPF, telefone, e-mail e os nomes da lista trocados por marcadores (ADR-0033).');
          const { document, ...result } = await runCase(run, agents, join(options.dataset, caso), checklist, notas);
          // O documento fica ao lado do relatório, para conferir as notas do juiz à mão.
          if (!sealed) {
            mkdirSync(documents, { recursive: true });
            writeFileSync(join(documents, `${agent}-${label}-${n}.md`), document);
          }
          runs.push({ n, ...result, erro: null, segundos: (Date.now() - started) / 1000 });
        } catch (error) {
          const erro = error instanceof Error ? error.message : String(error);
          // Erros transitórios (como 429) continuam tendo as outras tentativas.
          if (/^(?:Juiz|ata|requisitos) \([^)]+\): (?:Free usage limit reached|Your workspace is out of credits)\b/i.test(erro)) {
            exhausted.add(erro.startsWith('Juiz (') ? judgeKey : authorKey);
            log(mask(erro));
          }
          runs.push({ n, score: null, judged: [], erro: mask(erro), segundos: (Date.now() - started) / 1000 });
        }
      }
      const summary = summarize(runs.flatMap((r) => (r.score ? [r.score] : [])), options.vezes);
      cases.push({ agente: agent, juiz: run.judgeId, caso: label, runs, summary, notas: [...new Set(notas)] });
    }

  const report = mask(reportMarkdown({
    date: options.date,
    stage: options.stage,
    agents: options.agents,
    model: options.model,
    judgeModel: options.judgeModel,
    vezes: options.vezes,
    sealed,
    cases,
  }));
  const count = cases.reduce((total, c) => total + c.runs.length, 0);
  const passed = cases.every((c) => c.summary.passa);
  return { ...saveReport(options, name, report, passed, count, checklists.size), cases };
}

/** Uma execução de um caso: projeto novo, etapa, checagem e juiz. */
async function runCase(options: RunOptions, agents: Record<ProviderId, AgentPort>, caseDir: string, checklist: StageChecklist, notas: string[]) {
  return withProject(options, agents, caseDir, options.stage, async (project, workflow, tmp, meeting) => {
    if (options.stage === 'requisitos' && !existsSync(join(caseDir, 'ata-ref.md'))) {
      notas.push('sem `ata-ref.md`, a ata foi gerada pelo mesmo agente antes dos requisitos.');
      await runStage(workflow, options, 'ata');
    }
    await runStage(workflow, options, options.stage);

    const output = await readOutput(project, meeting, options.stage);
    // O workflow já restaurou os dados locais. Reaproveite a tabela da geração para o juiz e as evidências.
    const redactor = options.hiddenNames ? new Redactor(options.hiddenNames, workflow.deps.redaction.entries(PROJECT_ID)) : null;
    const mask = (text: string) => redactor?.mask(text) ?? text;
    const document = mask(output.document);
    const check = { ...output.check, sourceProblems: output.check.sourceProblems.map(mask) };
    const items = judgeItems(options.stage, checklist).map(({ id, kind, texto }) => ({ id: mask(id), kind, texto: mask(texto) }));
    if (new Set(items.map((item) => item.id)).size !== items.length) throw new Error('IDs repetidos após ocultar dados.');
    const raw = await judge(options, agents[options.judgeId], join(tmp, 'juiz'), document, items);
    const judged = readVerdicts(raw, items, document).map((item) => ({
      ...item,
      trecho: item.trecho && mask(item.trecho),
      motivo: item.motivo && mask(item.motivo),
    }));
    return { score: scoreRun(judged, check), judged, document };
  });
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
  let finished = false;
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
    if (event.type === 'fim') finished = true;
    else if (event.type === 'texto') text += event.text;
    else if (event.type === 'erro') throw new Error(`Juiz (${agent.provider}): ${event.message}`);
  }
  options.signal.throwIfAborted();
  if (!finished) throw new Error('O juiz interrompeu a resposta antes de terminar.');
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
  const args = new Map<string, string>();
  const invalid = () => {
    console.error(USAGE);
    return 1;
  };
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i]!;
    if (args.has(flag) || !flag.startsWith('--')) return invalid();
    const value = flag === '--reserva' ? 'true' : argv[++i]?.trim();
    if (!value || value.startsWith('--')) return invalid();
    args.set(flag, value);
  }
  const stage = args.get('--etapa');
  if (stage === 'transcricao') {
    console.error('O eval de transcrição ainda não está no npm run eval. Meça o Whisper com npm run bench:pipeline.');
    return 1;
  }
  const judged = EVAL_STAGES.find((s) => s === stage);
  const allowed = new Set(['--etapa', '--agente', '--vezes', '--casos', '--modelo', '--saida']);
  if (stage !== 'injecao') allowed.add('--dataset');
  if (judged || stage === 'arquitetura') allowed.add('--reserva');
  if (judged) for (const flag of ['--ocultar', '--juiz', '--modelo-juiz']) allowed.add(flag);
  if (stage === 'arquitetura' || stage === 'mudanca' || stage === 'cobertura') allowed.add('--requisitos');
  if (stage === 'roadmap') allowed.add('--arquitetura');
  if ([...args.keys()].some((flag) => !allowed.has(flag))) return invalid();

  const split = (value: string) => value.split(',').map((v) => v.trim());
  const evaluated = [...new Set(split(args.get('--agente') ?? 'claude'))] as ProviderId[];
  const providers = PROVIDERS.map((p) => p.id);
  const judge = (args.get('--juiz') ?? null) as ProviderId | null;
  const count = args.get('--vezes') ?? '3';
  const vezes = Number(count);
  const cases = args.has('--casos') ? split(args.get('--casos')!) : null;
  const hiddenNames = args.has('--ocultar') ? split(args.get('--ocultar')!) : null;
  const reserva = args.has('--reserva');
  const dataset = args.get('--dataset') ?? join(root, 'evals', reserva ? 'reserva' : 'dataset');
  const requirements = args.get('--requisitos') ?? null;
  const architecture = args.get('--arquitetura');
  if (
    !stage || (!judged && !['arquitetura', 'injecao', 'mudanca', 'roadmap', 'cobertura'].includes(stage)) ||
    !evaluated.every((id) => providers.includes(id)) || (judge && !providers.includes(judge)) ||
    !/^\d+$/.test(count) || !Number.isSafeInteger(vezes) || vezes < 1 ||
    cases?.includes('') || hiddenNames?.includes('') || (reserva && args.has('--dataset')) ||
    (stage === 'roadmap' && !architecture) || (stage === 'cobertura' && !requirements)
  ) return invalid();

  const sealed = stage !== 'injecao' && existsSync(join(dataset, SEALED_MARK));
  if ((reserva && !sealed) || (sealed && !judged && stage !== 'arquitetura')) return invalid();
  const changes = join(root, 'evals', 'mudanca');
  const available: readonly string[] = stage === 'injecao' ? INJECTION_STAGES
    : stage === 'mudanca' ? changeCases(changes, listCases(dataset)) : listCases(dataset);
  if (!available.length || cases?.some((c) => !available.includes(c))) return invalid();

  if (judge && evaluated.includes(judge))
    console.warn(`Aviso: ${judge} julga a si mesmo. O juiz roda numa sessão nova, mas o ideal é outro agente (ADR-0014).`);

  const controller = new AbortController();
  const options = {
    root, dataset, reports: args.get('--saida') ?? join(root, 'evals', 'reports'),
    agents: evaluated, vezes, cases: available.filter((c) => !cases || cases.includes(c)),
    model: args.get('--modelo') ?? null, date: new Date().toLocaleDateString('sv-SE'), signal: controller.signal,
  };
  const agents = { claude: new ClaudeAgent(), codex: new CodexAgent(), opencode: new OpencodeAgent() };
  const judges = judged ? evaluated.map((a) => judge ?? defaultJudge(a)) : [];
  for (const id of new Set([...evaluated, ...judges])) {
    const login = await agents[id].checkLogin();
    if (!login.installed || !login.loggedIn) {
      console.error(`${id}: ${login.detail || 'não instalado ou sem login'}. Entre no CLI antes de rodar o eval.`);
      return 1;
    }
  }

  const interrupt = () => {
    console.error('Interrompendo. O relatório sai com o que já rodou.');
    controller.abort('cancelar');
  };
  process.once('SIGINT', interrupt);
  try {
    let result: { path: string; passed: boolean };
    if (stage === 'injecao') {
      const stages = INJECTION_STAGES.filter((s) => options.cases.includes(s));
      result = await runInjectionEval({ ...options, stages }, agents);
    } else if (stage === 'cobertura' && requirements) {
      result = await runCoverageEval({ ...options, requirements }, agents);
    } else if (stage === 'mudanca') {
      result = await runChangeEval({ ...options, changes, requirements: requirements ?? join(root, APPROVED_REQUIREMENTS) }, agents);
    } else if (stage === 'arquitetura') {
      result = await runArchitectureEval({ ...options, sealed, requirements }, agents);
    } else if (stage === 'roadmap' && architecture) {
      result = await runRoadmapEval({ ...options, architecture }, agents);
    } else if (judged) {
      result = await runEval({ ...options, stage: judged, judge, judgeModel: args.get('--modelo-juiz') ?? null, hiddenNames }, agents);
    } else return invalid();
    console.log(`Relatório em ${result.path}`);
    return result.passed && !controller.signal.aborted ? 0 : 2;
  } finally {
    process.off('SIGINT', interrupt);
  }
}
