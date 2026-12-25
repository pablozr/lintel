import { execFile } from 'node:child_process';
import type { IssueChange, TrackedIssue } from '../domain/issue-export';
import type { IssueRepository, IssueTracker, NewIssue } from '../ports';

const LIST_LIMIT = 10_000;
const FIELDS = 'number,url,title,body,state,parent,blockedBy';

export interface GhResult {
  /** null quando o `gh` nem rodou. */
  code: number | string | null;
  stdout: string;
  stderr: string;
}
export type RunGh = (args: string[], input?: string) => Promise<GhResult>;

interface GhIssue extends Pick<TrackedIssue, 'number' | 'url' | 'title' | 'body'> {
  state: string;
  parent: { url: string } | null;
  blockedBy: { nodes: { url: string }[]; totalCount: number };
}

/** O GitHub pelo CLI que a pessoa já instalou e logou: o Lintel não vê o token (ADR-0038). */
export class GhIssues implements IssueTracker {
  constructor(private readonly run: RunGh = runGh) {}

  async repository(name: string): Promise<IssueRepository> {
    const found = JSON.parse(await this.gh(['repo', 'view', name, '--json', 'nameWithOwner,url,visibility,hasIssuesEnabled,isArchived'])) as {
      nameWithOwner: string;
      url: string;
      visibility: string;
      hasIssuesEnabled: boolean;
      isArchived: boolean;
    };
    if (found.isArchived) throw new Error(`O repositório ${found.nameWithOwner} está arquivado.`);
    if (!found.hasIssuesEnabled) throw new Error(`O repositório ${found.nameWithOwner} está com as Issues desligadas.`);
    return { name: found.nameWithOwner, url: found.url, public: found.visibility === 'PUBLIC' };
  }

  async list(repository: string, mark: string): Promise<TrackedIssue[]> {
    // O filtro roda no `gh`, para não trazer o corpo das issues que não são deste projeto.
    const filter = `{total: length, issues: map(select(.body | contains(${JSON.stringify(mark)})))}`;
    const out = await this.gh(['issue', 'list', '-R', repository, '--state', 'all', '--limit', String(LIST_LIMIT), '--json', FIELDS, '--jq', filter]);
    const { total, issues } = JSON.parse(out) as { total: number; issues: GhIssue[] };
    if (total >= LIST_LIMIT) throw new Error(`O repositório tem issues demais (${LIST_LIMIT} ou mais) para conferir o que já foi exportado.`);
    return issues.map(({ number, url, title, body, state, parent, blockedBy }) => ({
      number,
      url,
      title,
      body,
      closed: state === 'CLOSED',
      parent: parent?.url ?? null,
      blockedBy: blockedBy.nodes.map((n) => n.url),
    }));
  }

  async create(repository: string, issue: NewIssue): Promise<string> {
    const out = await this.gh(
      [
        ...['issue', 'create', '-R', repository, `--title=${issue.title}`, '--body-file', '-'],
        ...(issue.parent ? ['--parent', issue.parent] : []),
        ...issue.blockedBy.flatMap((url) => ['--blocked-by', url]),
      ],
      issue.body,
    );
    const url = out.match(/https:\/\/\S+\/issues\/\d+/)?.[0];
    if (!url) throw new Error('O GitHub não devolveu o endereço da issue criada.');
    return url;
  }

  async update(url: string, change: IssueChange): Promise<void> {
    await this.gh(
      [
        ...['issue', 'edit', url],
        ...(change.title === undefined ? [] : [`--title=${change.title}`]),
        ...(change.body === undefined ? [] : ['--body-file', '-']),
        ...(change.parent ? ['--parent', change.parent] : []),
        ...change.block.flatMap((other) => ['--add-blocked-by', other]),
        ...change.unblock.flatMap((other) => ['--remove-blocked-by', other]),
      ],
      change.body,
    );
  }

  private async gh(args: string[], input?: string): Promise<string> {
    const { code, stdout, stderr } = await this.run(args, input);
    if (code === 0) return stdout;
    if (code === 'ENOENT') throw new Error('O GitHub CLI não foi encontrado. Instale por cli.github.com, rode "gh auth login" e reabra o Lintel.');
    if (code === 4) throw new Error('O GitHub CLI não está logado. Rode "gh auth login" num terminal e tente de novo.');
    if (/unknown flag|unknown json field/i.test(stderr)) throw new Error('O GitHub CLI instalado é antigo. Atualize para a versão 2.102 ou mais nova.');
    if (/could not resolve to a repository/i.test(stderr)) throw new Error('Repositório não encontrado, ou a sua conta não tem acesso a ele.');
    throw new Error(`O GitHub recusou: ${stderr.trim().split('\n')[0] || 'sem resposta.'}`);
  }
}

function runGh(args: string[], input?: string): Promise<GhResult> {
  return new Promise((done) => {
    const child = execFile(
      'gh',
      args,
      { env: { ...process.env, GH_PROMPT_DISABLED: '1' }, timeout: 120_000, maxBuffer: 256 * 1024 * 1024, windowsHide: true, encoding: 'utf8' },
      (error, stdout, stderr) => done({ code: error ? (error.code ?? null) : 0, stdout, stderr }),
    );
    // Se o `gh` nem abriu, o erro já chega no callback; o do pipe é só eco dele.
    child.stdin?.on('error', () => undefined);
    child.stdin?.end(input ?? '');
  });
}
