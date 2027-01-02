import { CURRENT_STATE_SKILL } from '../../../../shared/current-state';
import { STAGES, type ChatMessage, type RunEventKind, type RunState, type Thinking, type ToolCall } from '../../../../shared/contracts';
import { readableText } from '../../../platform/errors';
import { buildHandoff } from '../domain/handoff';
import { stageSources } from '../domain/review-loop';
import {
  ACTIVE_RUN_STATES,
  manualEditsCommitMessage,
  RESUME_PROMPT,
  runCommitMessage,
  type RunRecord,
} from '../domain/run';
import { normalizePath, PROVIDER_FOLDERS, runScope, splitByScope } from '../domain/write-scope';
import type { NewMessage, RunContext, StageCheckResult, WorkflowDeps } from '../ports';
import { CodeRun } from './code-run';
import { continueReview } from './continue-review';
import { linkHunches } from './link-hunches';
import { RedactedRun } from './redacted-run';

/** O que saiu da pasta da etapa e o git não conseguiu desfazer. */
interface UndoFailure {
  paths: string[];
  reason: string;
}

/** Diff guardado na mensagem. Acima disso ele é cortado: o commit tem o resto. */
const MAX_DIFF_CHARS = 200_000;

/**
 * O job de uma execução (ADR-0021). Nunca lança: o resultado fica na execução e no chat,
 * porque repetir o job rodaria o provedor de novo.
 */
export async function runAgent(deps: WorkflowDeps, runId: string, ctx: RunContext): Promise<void> {
  const run = deps.chat.getRun(runId);
  if (!run || !ACTIVE_RUN_STATES.includes(run.state)) return;
  const thread = new RunThread(deps, run);
  let code: CodeRun | null = null;
  /** A cópia do código está sendo montada: cancelar pode derrubar a montagem. */
  let mounting = false;

  try {
    const session = deps.chat.getSession(run.sessionId);
    const skill = deps.skills.get(run.skill);
    if (!session || !skill) return thread.finish('erro', `Execução sem ${session ? 'skill' : 'sessão'}.`);
    if (skill.stages && !skill.stages.includes(run.stage)) return thread.finish('erro', 'A skill não pertence a esta etapa.');
    const dir = deps.projectDir(run.projectId);
    const scope = runScope(run.stage, run.skill);
    const readsCode = run.skill === CURRENT_STATE_SKILL;
    thread.setState('rodando');

    // A ata é o primeiro documento com aprovação. Reuniões fornecem a gravação original.
    const source = STAGES[STAGES.findIndex((s) => s.id === run.stage) - 1];
    // O estado atual descreve o que já existe: não parte dos Requisitos (ADR-0049).
    if (!readsCode && source && source.id !== 'reunioes' && !(await deps.approved(dir, source.id)))
      return thread.finish('erro', `Aprove a versão atual de ${source.label} antes de iniciar esta etapa.`);
    if (run.skill === 'arquiteto' && deps.code.links.get(run.projectId) && !(await deps.code.approvals.get(dir))?.upToDate)
      return thread.finish('erro', 'Este projeto tem um repositório ligado: aprove a versão atual do estado atual antes de propor a arquitetura.');

    // Com dados ocultos, o agente trabalha numa cópia da pasta em que eles viraram marcadores (ADR-0033).
    const redacted = await RedactedRun.open(deps, run);
    // Da cópia, o resultado teria de passar pela junção, e do outro lado dela nada tem versão.
    const linked = redacted || readsCode ? await deps.workspace.ignoredLinks(dir, scope) : [];
    if (linked.length)
      return thread.finish(
        'erro',
        `A pasta da etapa (${linked.join(', ')}) é um link ou uma junção para outro lugar, e o .gitignore do projeto manda ignorá-la. O Lintel não entra nela, porque mudaria arquivos dos quais o git não guarda versão. Nada foi enviado ao agente. Para continuar, ponha uma pasta comum no lugar, ou tire a regra do .gitignore.`,
      );
    // Uma sessão que começou com outra lista (ou sem ela) não continua: lembraria do que agora é oculto.
    const sameSession = !session.providerSessionId || session.redaction === (redacted?.fingerprint ?? null);

    // Retomando depois de o app fechar, o que está na pasta é da própria execução.
    // A pasta do código é apagada no fim de cada execução: não há o que retomar.
    const reopened = (!readsCode && sameSession && ctx.checkpoint?.providerSession) || null;
    await deps.workspace.ignoreLocally(dir, PROVIDER_FOLDERS);
    if (!reopened) await deps.workspace.commitAll(dir, manualEditsCommitMessage);
    mounting = readsCode;
    if (readsCode) code = await CodeRun.open(deps, run, redacted);
    const work = code ? await code.prepare(dir) : (redacted?.dir ?? dir);
    const leftOut = code ? [] : ((await redacted?.prepare(dir, scope, !!reopened)) ?? []);
    if (code) thread.notice(code.sent);

    const resume = reopened ?? (!readsCode && sameSession ? session.providerSessionId : null);
    if (!resume && leftOut.length) thread.notice(`Com os dados pessoais ocultos, estes arquivos não foram para o agente, porque não são texto: ${leftOut.join(', ')}`);
    let prompt = run.request;
    let loadSkill = !resume;
    if (code) prompt = code.prompt(run.request);
    else if (reopened) prompt = RESUME_PROMPT;
    else if (resume) {
      // Execuções automáticas não têm mensagem do usuário, por isso vale a última mensagem de qualquer autor.
      const previousId = deps.chat.previousRunId(run.projectId, run.stage, run.id);
      const previousRun = previousId ? deps.chat.getRun(previousId) : null;
      loadSkill = previousRun?.sessionId !== session.id || previousRun.skill !== run.skill;
    } else {
      // Nada do estado atual vai no repasse: pedido, resposta e avisos falam do código, e o aceite é por provedor (ADR-0049).
      const history = deps.chat
        .messages(run.projectId, run.stage)
        .filter((m) => m.runId !== run.id && !(m.runId && deps.chat.getRun(m.runId)?.skill === CURRENT_STATE_SKILL));
      if (history.length) {
        prompt = buildHandoff({
          from: lastProvider(history),
          history,
          stageFiles: await deps.workspace.listFiles(dir, scope),
          request: run.request,
        });
      }
    }

    if (redacted) prompt = redacted.prompt(prompt, loadSkill);

    await code?.confirm().catch((error: unknown) => {
      if (!ctx.signal.aborted) throw error;
    });
    // Parada enquanto a cópia era montada (pela pessoa, ou porque desligou ou trocou a pasta): nada é enviado.
    if (code && ctx.signal.aborted) {
      if (ctx.signal.reason === 'cancelar') thread.finish('cancelado', null, 'Execução cancelada. Nada foi enviado.');
      return;
    }
    mounting = false;
    let finished = false;
    let providerError: string | null = null;
    const blocked = new Set<string>();
    try {
      const events = deps.agents[run.provider].run({
        cwd: work,
        prompt,
        skill,
        scope,
        resume,
        loadSkill,
        model: run.model,
        effort: run.effort,
        signal: ctx.signal,
      });
      for await (const event of redacted ? redacted.reveal(events) : events) {
        if (event.type === 'sessao') {
          // A sessão do estado atual nasce numa pasta temporária: a conversa da etapa fica como estava.
          if (readsCode) continue;
          if (session.providerSessionId !== event.session) {
            deps.chat.setProviderSession(session.id, event.session, redacted?.fingerprint ?? null);
            session.providerSessionId = event.session;
          }
          ctx.save({ providerSession: event.session }, 0.5);
        } else if (event.type === 'texto') thread.text(event.text);
        else if (event.type === 'pensamento') thread.think(event.text);
        else if (event.type === 'ferramenta') thread.tool(event.tool);
        else if (event.type === 'arquivo-alterado') thread.emit({ type: 'arquivo-alterado', path: event.path });
        else if (event.type === 'bloqueado') blocked.add(normalizePath(event.path));
        else if (event.type === 'erro') providerError = event.message || 'O provedor retornou um erro.';
        else if (event.type === 'fim') finished = true;
      }
    } catch (error) {
      if (!ctx.signal.aborted) providerError = redacted ? redacted.unmask(errorText(error)) : errorText(error);
    }

    const undoWork = async () => {
      // Na cópia, desfazer através de uma junção apagaria arquivos de fora dela.
      if (work !== dir) await deps.redactedCopy.cutLinks(work);
      await deps.workspace.discard(work, await deps.workspace.changedFiles(work));
    };
    if (ctx.signal.aborted) {
      // Pausar (fechar o app com "continuar depois") deixa tudo como está para o job retomar.
      if (ctx.signal.reason !== 'cancelar') return;
      try {
        await undoWork();
      } catch (error) {
        throw new Error(`Não deu para desfazer o que a execução mudou nos arquivos: ${errorText(error)}`, { cause: error });
      }
      return thread.finish('cancelado', null, 'Execução cancelada. O que ela tinha mudado nos arquivos foi desfeito.');
    }
    if (!finished) providerError ??= 'O provedor interrompeu a resposta antes de terminar. Tente de novo.';
    if (providerError !== null) {
      await undoWork();
      return thread.finish('erro', providerError);
    }

    // Da cópia só volta o que está na pasta da etapa, já com os dados de verdade.
    const left = await (code ?? redacted)?.bringBack(dir, scope);
    for (const notice of left?.notices ?? []) thread.notice(notice);

    // Segunda camada do escopo (ADR-0020): o que caiu fora da pasta da etapa é desfeito.
    const strayed = new Set<string>();
    const discardStrayed = async () => {
      const changed = await deps.workspace.changedFiles(dir);
      const { inside, outside } = splitByScope(changed, scope);
      for (const path of outside) strayed.add(path);
      let stuck: UndoFailure | null = null;
      if (outside.length)
        await deps.workspace.discard(dir, outside).catch((error: unknown) => {
          stuck = { paths: outside, reason: readableText(error) };
        });
      return { changed, inside, stuck: stuck as UndoFailure | null };
    };

    // Antes da checagem: se ela falhar, o que saiu do escopo já não está no disco.
    const { changed: changedByAgent, stuck: firstStuck } = await discardStrayed();
    let checks: StageCheckResult | null = null;
    let checkError = '';
    try {
      checks = code ? await code.check(dir) : await deps.checks.afterRun(run.stage, dir, run.skill, changedByAgent.map(normalizePath));
    } catch (error) {
      checkError = readableText(error);
    }

    // De novo: a checagem gera arquivos derivados, e um processo atrasado pode ter escrito mais.
    // O que a primeira passada não desfez é tentado outra vez.
    const { inside, stuck } = await discardStrayed().catch((error: unknown) => ({
      inside: [] as string[],
      // Sem saber como a pasta ficou, o que a primeira passada não desfez segue por conferir.
      stuck: { paths: firstStuck?.paths ?? [], reason: readableText(error) },
    }));
    const outside = [...(left?.refused ?? []), ...[...strayed].filter((path) => !stuck?.paths.includes(path))];
    const violations: string[] = [...(left?.problems ?? [])];
    if (outside.length) violations.push(`A execução escreveu fora da pasta da etapa, e isso foi desfeito: ${outside.join(', ')}`);
    if (blocked.size) violations.push(`A execução tentou escrever fora da pasta da etapa e foi barrada: ${[...blocked].join(', ')}`);
    if (!checks || stuck) {
      const failures: string[] = [];
      const kept = inside.length ? 'as mudanças da etapa ficaram na pasta, sem commit' : '';
      if (!checks) failures.push(`A checagem da etapa falhou${kept && `, e ${kept}`}: ${checkError}`);
      else if (kept) failures.push(`Por isso ${kept}.`);
      if (stuck) {
        const where = stuck.paths.length ? ` Confira: ${stuck.paths.join(', ')}.` : '';
        failures.unshift(`O desfazer do que saiu da pasta da etapa não terminou.${where} ${stuck.reason}`);
      }
      return thread.finish('erro', [...failures, ...violations].join('\n'));
    }
    if (inside.length) {
      const diff = await deps.workspace.stage(dir, inside);
      const folder = scope[0]?.replace(/\/$/, '') ?? run.stage;
      const commit = await deps.workspace.commitStaged(dir, runCommitMessage(folder, run.skill, run.provider));
      thread.changes(inside, diff, commit);
    }
    // O `changedFiles` não mostra o que o git ignora: sem isto, a execução terminaria pronta e calada.
    await deps.workspace.noticeIgnored(dir, scope);
    if (violations.length) return thread.finish('erro', violations.join('\n'));
    thread.finish('pronto');
    const sources = stageSources(run.stage, run.skill);
    continueReview(deps, run, checks, changedByAgent.map(normalizePath).some((path) => sources.includes(path)));
  } catch (error) {
    // Cancelar também derruba a montagem da cópia do código: isso não é erro.
    if (mounting && ctx.signal.aborted && ctx.signal.reason === 'cancelar') thread.finish('cancelado', null, 'Execução cancelada.');
    else thread.finish('erro', readableText(error));
  } finally {
    // Sem esperar: a ligação do palpite é um extra e não segura a fila.
    if (run.stage === 'arquitetura') void linkHunches(deps, run.id, run.projectId);
    // Também em erro, cancelamento e pausa: a cópia do código não sobrevive à execução.
    await code?.dispose();
  }
}

/** Junta o que a execução produziu e grava no chat no fim. */
class RunThread {
  private answer = '';
  private thought = '';
  private startedAt = 0;
  private thoughtMs = 0;
  private readonly tools: ToolCall[] = [];
  private result: Pick<ChatMessage, 'files' | 'diff' | 'commit'> = { files: [], diff: null, commit: null };

  constructor(
    private readonly deps: WorkflowDeps,
    private readonly run: RunRecord,
  ) {}

  emit(event: RunEventKind): void {
    this.deps.emit({ runId: this.run.id, projectId: this.run.projectId, stage: this.run.stage, event });
  }

  setState(state: RunState, error: string | null = null): void {
    this.deps.chat.updateRun(this.run.id, { state, error });
    if (state === 'rodando') this.startedAt = this.now();
    this.emit({ type: 'estado', state });
  }

  text(chunk: string): void {
    this.answer += chunk;
    this.emit({ type: 'texto', text: chunk });
  }

  think(chunk: string): void {
    this.thought += chunk;
    this.thoughtMs = this.now() - this.startedAt;
    this.emit({ type: 'pensamento', text: chunk });
  }

  tool(tool: ToolCall): void {
    this.tools.push(tool);
    this.emit({ type: 'ferramenta', tool });
  }

  changes(files: string[], diff: string, commit: string | null): void {
    const clipped = diff.length > MAX_DIFF_CHARS ? `${diff.slice(0, MAX_DIFF_CHARS)}\n… (diff cortado; o commit tem tudo)` : diff;
    this.result = { files, diff: clipped, commit };
  }

  notice(text: string): void {
    this.add({ role: 'sistema', text });
  }

  /** Grava a resposta, o aviso ou o erro e fecha a execução. */
  finish(state: Exclude<RunState, 'na-fila' | 'rodando'>, error: string | null = null, notice?: string): void {
    if (this.answer.trim() || this.thought.trim() || this.tools.length || this.result.files.length)
      this.add({ role: 'agente', text: this.answer.trim(), tools: this.tools, ...this.result, thinking: this.thinking() });
    if (notice) this.notice(notice);
    if (error) {
      this.add({ role: 'erro', text: error });
      this.emit({ type: 'erro', message: error });
    }
    this.setState(state, error);
    if (state === 'pronto') this.emit({ type: 'fim' });
  }

  private thinking(): Thinking | null {
    const text = this.thought.trim();
    return text ? { text, ms: Math.max(0, this.thoughtMs) } : null;
  }

  private now(): number {
    return Date.parse(this.deps.clock.now());
  }

  private add(message: Partial<NewMessage> & Pick<NewMessage, 'role' | 'text'>): void {
    this.deps.chat.addMessage(this.run.projectId, this.run.stage, {
      provider: this.run.provider,
      model: this.run.model,
      runId: this.run.id,
      tools: [],
      files: [],
      diff: null,
      commit: null,
      thinking: null,
      ...message,
    });
  }
}

function lastProvider(history: readonly ChatMessage[]) {
  return [...history].reverse().find((m) => m.role === 'agente')?.provider ?? null;
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
