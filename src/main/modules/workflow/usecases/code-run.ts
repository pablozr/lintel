import { CURRENT_STATE_FILES } from '../../../../shared/current-state';
import { CODE_CONSENT_VERSION, PROVIDERS, type ProviderId } from '../../../../shared/contracts';
import { summarizeCode } from '../domain/code-summary';
import { checkCurrentState, codeBlockReason, nameResidue } from '../domain/current-state';
import { manualEditsCommitMessage, type RunRecord } from '../domain/run';
import { isInScope, PROVIDER_FOLDERS } from '../domain/write-scope';
import type { CodeLink, StageCheckResult, WorkflowDeps } from '../ports';
import type { RedactedRun } from './redacted-run';

/** O Windows não diferencia maiúsculas em nome de pasta. */
export function samePath(a: string, b: string): boolean {
  return process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b;
}

/** Por que o código não pode ir a este provedor agora, ou null se pode. */
export function codeRefusal(deps: Pick<WorkflowDeps, 'code'>, projectId: string, provider: ProviderId): string | null {
  const link = deps.code.links.get(projectId);
  if (!link) return 'Ligue o projeto a um repositório antes de gerar o estado atual.';
  const blocked = codeBlockReason(provider);
  if (blocked) return blocked;
  if (link.consents[provider]?.version !== CODE_CONSENT_VERSION) {
    const label = PROVIDERS.find((p) => p.id === provider)?.label ?? provider;
    return `Aceite o envio do código deste repositório a ${label} no quadro "Repositório ligado" antes de gerar o estado atual.`;
  }
  return null;
}

/**
 * Uma execução que lê o repositório ligado (ADR-0049): o agente trabalha numa pasta temporária com a
 * cópia filtrada em `codigo/` e o estado atual em `atual/`, e só este volta.
 */
export class CodeRun {
  /** O que foi e o que ficou fora, para o chat. */
  sent = '';
  private files: string[] = [];
  private dir = '';

  private constructor(
    private readonly deps: WorkflowDeps,
    private readonly run: RunRecord,
    private readonly link: CodeLink,
    private readonly redacted: RedactedRun | null,
  ) {}

  static async open(deps: WorkflowDeps, run: RunRecord, redacted: RedactedRun | null): Promise<CodeRun> {
    const refusal = codeRefusal(deps, run.projectId, run.provider);
    if (refusal) throw new Error(refusal);
    return new CodeRun(deps, run, deps.code.links.get(run.projectId)!, redacted);
  }

  async prepare(projectDir: string): Promise<string> {
    const code = await this.deps.code.source.read(this.link.path);
    if (!code.files.length) throw new Error('Nenhum arquivo do repositório pode ir ao agente. O repositório tem commits e arquivos de texto?');
    this.files = code.files.map((f) => f.path);
    this.sent = summarizeCode(code);

    const copy = code.files.map((f) => this.hidden(`codigo/${f.path}`, f.content));
    for (const path of Object.values(CURRENT_STATE_FILES)) {
      const content = await this.deps.workspace.readText(projectDir, path);
      if (content !== null) copy.push(this.hidden(path, content));
    }
    this.requireHidden(copy);

    this.dir = await this.deps.code.workspace.create(this.run.id, copy);
    await this.deps.workspace.ignoreLocally(this.dir, PROVIDER_FOLDERS);
    await this.deps.workspace.commitAll(this.dir, 'cópia do repositório');
    return this.dir;
  }

  /**
   * Montar a cópia demora, e nesse meio tempo a pessoa pode desligar, trocar a pasta ou mudar o aceite.
   * Chamado logo antes de enviar.
   */
  async confirm(): Promise<void> {
    const path = await this.deps.code.source.root(this.link.path);
    const refusal = codeRefusal(this.deps, this.run.projectId, this.run.provider);
    if (refusal) throw new Error(refusal);
    if (!samePath(this.deps.code.links.get(this.run.projectId)!.path, this.link.path))
      throw new Error('O repositório ligado mudou enquanto a cópia era preparada. Nada foi enviado; tente de novo.');
    // Movida com um atalho (junção) no lugar: tentar de novo não resolve.
    if (!samePath(path, this.link.path))
      throw new Error('A pasta ligada foi movida ou virou um atalho para outro lugar. Nada foi enviado: use "Trocar pasta…" para ligá-la de novo.');
  }

  prompt(request: string): string {
    return `${request}\n\nO repositório está na pasta codigo/, uma cópia somente leitura com ${this.files.length} arquivos. Cite os arquivos sem o prefixo codigo/.`;
  }

  /** Leva ao projeto o que mudou em `atual/`; o resto morre com a pasta temporária. Devolve o que foi recusado. */
  async bringBack(projectDir: string, scope: readonly string[]): Promise<string[]> {
    if (this.redacted) return this.redacted.bringBack(projectDir, scope, this.dir);
    const changed = await this.deps.workspace.changedFiles(this.dir);
    await this.deps.workspace.commitAll(projectDir, manualEditsCommitMessage);
    const files = changed.filter((path) => isInScope(path, scope)).map((path) => ({ from: `${this.dir}/${path}`, to: `${projectDir}/${path}` }));
    await this.deps.redactedCopy.bringBack(files, (text) => text);
    return changed.filter((path) => !isInScope(path, scope));
  }

  async check(projectDir: string): Promise<StageCheckResult> {
    const [diagram, summary] = await Promise.all(
      [CURRENT_STATE_FILES.diagram, CURRENT_STATE_FILES.summary].map((path) => this.deps.workspace.readText(projectDir, path)),
    );
    return { written: [], problems: checkCurrentState(diagram!, summary!, this.files), reviewFindings: null, next: null };
  }

  async dispose(): Promise<void> {
    // Se a pasta estiver presa, a limpeza da próxima abertura do app resolve.
    await this.deps.code.workspace.remove(this.run.id).catch((error: unknown) => console.warn('cópia do código não apagada', error));
  }

  private hidden(path: string, content: string) {
    return this.redacted ? this.redacted.mask(path, content) : { path, content };
  }

  /** Com dados ocultos, ou os marcadores pegam tudo o que se sabe procurar, ou nada é enviado. */
  private requireHidden(copy: readonly { path: string; content: string }[]): void {
    const names = this.redacted?.names;
    if (!names) return;
    const left = copy.filter((f) => nameResidue(`${f.path}\n${f.content}`, names)).map((f) => f.path);
    if (left.length)
      throw new Error(
        `Nada foi enviado: não dá para ocultar os dados pessoais nestes arquivos, onde um nome aparece grudado a outras letras: ${left.join(', ')}.`,
      );
  }
}
