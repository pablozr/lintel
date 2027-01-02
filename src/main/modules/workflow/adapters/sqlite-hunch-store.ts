import type { AnsweredHunch } from '../../../../shared/contracts';
import type { Database } from '../../../platform/db';
import type { HunchLink, HunchStore, StoredHunch } from '../ports';

/** Os palpites nas tabelas `hunch_*` do app. */
export class SqliteHunchStore implements HunchStore {
  constructor(private readonly db: Database) {
    // Desde a primeira gravação: regravar move a linha, e a versão antiga ficaria legível numa página livre.
    db.exec('PRAGMA secure_delete = ON');
  }

  claim(runId: string, projectId: string): boolean {
    return this.db.prepare('INSERT OR IGNORE INTO hunch_rounds (run_id, project_id, shown) VALUES (?, ?, 0)').run(runId, projectId).changes === 1;
  }

  questions(runId: string): StoredHunch[] | null {
    const row = this.db.prepare('SELECT questions FROM hunch_rounds WHERE run_id = ?').get(runId);
    return row ? (JSON.parse(String(row['questions'])) as StoredHunch[]) : null;
  }

  save(runId: string, questions: readonly StoredHunch[]): void {
    // `shown` é contado uma vez, na primeira gravação. Nulo é rodada de versão anterior, e continua nulo.
    this.db
      .prepare('UPDATE hunch_rounds SET questions = ?, shown = CASE shown WHEN 0 THEN ? ELSE shown END WHERE run_id = ?')
      .run(JSON.stringify(questions), questions.length, runId);
  }

  asked(projectId: string): { runId: string; questions: StoredHunch[]; whole: boolean } | null {
    return (
      this.db
        .prepare('SELECT run_id, questions, shown FROM hunch_rounds WHERE project_id = ? ORDER BY rowid')
        .all(projectId)
        .map((row) => {
          const questions = JSON.parse(String(row['questions'])) as StoredHunch[];
          return { runId: String(row['run_id']), questions, whole: questions.length === row['shown'] };
        })
        .find(({ questions }) => questions.some(isAnswered)) ?? null
    );
  }

  answered(projectId: string): AnsweredHunch[] {
    return this.asked(projectId)?.questions.filter(isAnswered) ?? [];
  }

  claimLinks(runId: string, version: string): boolean {
    return this.db.prepare("UPDATE hunch_rounds SET decisions = ?, links = '[]' WHERE run_id = ? AND decisions IS NOT ?").run(version, runId, version).changes === 1;
  }

  saveLinks(runId: string, version: string, links: readonly HunchLink[]): void {
    this.db.prepare('UPDATE hunch_rounds SET links = ? WHERE run_id = ? AND decisions = ?').run(JSON.stringify(links), runId, version);
  }

  links(runId: string, version: string): HunchLink[] {
    const row = this.db.prepare('SELECT links FROM hunch_rounds WHERE run_id = ? AND decisions = ?').get(runId, version);
    return row ? (JSON.parse(String(row['links'])) as HunchLink[]) : [];
  }

  muted(projectId: string): boolean {
    return !!this.db.prepare('SELECT 1 FROM hunch_muted WHERE project_id = ?').get(projectId);
  }

  mute(projectId: string): void {
    this.db.prepare('INSERT OR IGNORE INTO hunch_muted (project_id) VALUES (?)').run(projectId);
  }

  unmuteAll(): void {
    this.db.exec('DELETE FROM hunch_muted');
  }

  clear(): boolean {
    this.db.exec("UPDATE hunch_rounds SET questions = '[]', decisions = NULL, links = '[]'");
    // O WAL também guarda o texto. Com outro programa lendo o banco, o SQLite não limpa nem dá erro: devolve `busy`.
    return this.db.prepare('PRAGMA wal_checkpoint(TRUNCATE)').get()?.['busy'] === 0;
  }
}

function isAnswered(hunch: StoredHunch): hunch is AnsweredHunch {
  return typeof hunch.answer === 'string';
}
