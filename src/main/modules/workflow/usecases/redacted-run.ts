import { isReducedInCopy, REDACTION_NOTE, redactionFingerprint, Redactor, UnmaskStream } from '../domain/redaction';
import { manualEditsCommitMessage, type RunRecord } from '../domain/run';
import { isInScope, normalizePath, PROVIDER_FOLDERS } from '../domain/write-scope';
import type { AgentEvent, WorkflowDeps } from '../ports';

/** Uma execução com dados ocultos (ADR-0033): o que vai ao agente sai com marcadores, e o que volta, sem eles. */
export class RedactedRun {
  private constructor(
    private readonly deps: WorkflowDeps,
    private readonly projectId: string,
    private readonly redactor: Redactor,
    readonly fingerprint: string,
    /** A cópia em que o agente trabalha. */
    readonly dir: string,
    /** Os nomes que o projeto esconde. */
    readonly names: readonly string[],
  ) {}

  /** Null se o projeto não oculta dados. */
  static async open(deps: WorkflowDeps, { projectId, stage }: RunRecord): Promise<RedactedRun | null> {
    const names = await deps.redaction.names(projectId);
    if (!names) return null;
    const fingerprint = redactionFingerprint(names);
    const redactor = new Redactor(names, deps.redaction.entries(projectId));
    return new RedactedRun(deps, projectId, redactor, fingerprint, deps.redactedCopy.dir(projectId, fingerprint, stage), names);
  }

  /** Deixa a cópia igual ao projeto. Retomando, ela já tem o que o agente fez e fica como está. */
  async prepare(projectDir: string, resuming: boolean): Promise<string[]> {
    if (resuming && (await this.deps.redactedCopy.exists(this.dir))) return [];
    const leftOut = await this.deps.redactedCopy.refresh(projectDir, this.dir, {
      path: (path) => this.redactor.mask(path),
      content: (path, content) => this.redactor.maskFile(path, content),
    });
    await this.deps.workspace.ignoreLocally(this.dir, PROVIDER_FOLDERS);
    await this.deps.workspace.commitAll(this.dir, 'cópia do projeto');
    return leftOut;
  }

  /** O caminho e o conteúdo de um arquivo com marcadores. */
  mask(path: string, content: string): { path: string; content: string } {
    return { path: this.redactor.mask(path), content: this.redactor.maskFile(path, content) };
  }

  /** O pedido com marcadores. A explicação deles vai no fim, porque o começo pode ser o comando da skill. */
  prompt(text: string, explain: boolean): string {
    const masked = this.redactor.mask(text);
    // Antes de o agente responder: se o app fechar agora, os marcadores continuam tendo volta.
    this.deps.redaction.save(this.projectId, this.redactor.entries);
    return explain ? `${masked}\n\n${REDACTION_NOTE}` : masked;
  }

  unmask(text: string): string {
    return this.redactor.unmask(text);
  }

  /** Os eventos do agente com os dados de volta, mesmo com um marcador partido entre dois pedaços. */
  async *reveal(events: AsyncIterable<AgentEvent>): AsyncIterable<AgentEvent> {
    const streams = { texto: new UnmaskStream(this.redactor), pensamento: new UnmaskStream(this.redactor) };
    let open: keyof typeof streams | null = null;
    for await (const event of events) {
      if (open && event.type !== open) {
        const text = streams[open].flush();
        if (text) yield { type: open, text };
        open = null;
      }
      if (event.type === 'texto' || event.type === 'pensamento') {
        open = event.type;
        const text = streams[event.type].push(event.text);
        if (text) yield { type: event.type, text };
      } else yield this.revealEvent(event);
    }
    const rest = open && streams[open].flush();
    if (open && rest) yield { type: open, text: rest };
  }

  /** Leva ao projeto o que o agente mudou na pasta da etapa. Devolve o que não pôde ir. */
  async bringBack(projectDir: string, scope: readonly string[], from = this.dir): Promise<string[]> {
    const changed = await this.deps.workspace.changedFiles(from);
    // O que a pessoa editou enquanto o agente trabalhava vira versão antes, para não se perder.
    await this.deps.workspace.commitAll(projectDir, manualEditsCommitMessage);
    const refused: string[] = [];
    const files: { from: string; to: string }[] = [];
    for (const path of changed) {
      const target = normalizePath(this.unmask(path));
      if (!isInScope(target, scope) || isReducedInCopy(target)) refused.push(target);
      else files.push({ from: `${from}/${path}`, to: `${projectDir}/${target}` });
    }
    await this.deps.redactedCopy.bringBack(files, (text) => this.unmask(text));
    return refused;
  }

  private revealEvent(event: Exclude<AgentEvent, { type: 'texto' | 'pensamento' }>): AgentEvent {
    if (event.type === 'ferramenta') return { ...event, tool: { ...event.tool, detail: this.unmask(event.tool.detail) } };
    if (event.type === 'arquivo-alterado' || event.type === 'bloqueado') return { ...event, path: this.unmask(event.path) };
    if (event.type === 'erro') return { ...event, message: this.unmask(event.message) };
    return event;
  }
}
