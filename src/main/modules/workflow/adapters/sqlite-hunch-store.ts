import type { AnsweredHunch } from '../../../../shared/contracts';
import type { Database } from '../../../platform/db';
import type { HunchStore, StoredHunch } from '../ports';

/** Os palpites nas tabelas `hunch_*` do app. */
export class SqliteHunchStore implements HunchStore {
  constructor(private readonly db: Database) {
    // Desde a primeira gravação: regravar move a linha, e a versão antiga ficaria legível numa página livre.
    db.exec('PRAGMA secure_delete = ON');
  }

  claim(runId: string, projectId: string): boolean {
    return this.db.prepare('INSERT OR IGNORE INTO hunch_rounds (run_id, project_id) VALUES (?, ?)').run(runId, projectId).changes === 1;
  }

  questions(runId: string): StoredHunch[] | null {
    const row = this.db.prepare('SELECT questions FROM hunch_rounds WHERE run_id = ?').get(runId);
    return row ? (JSON.parse(String(row['questions'])) as StoredHunch[]) : null;
  }

  save(runId: string, questions: readonly StoredHunch[]): void {
    this.db.prepare('UPDATE hunch_rounds SET questions = ? WHERE run_id = ?').run(JSON.stringify(questions), runId);
  }

  answered(projectId: string): AnsweredHunch[] {
    return this.db
      .prepare('SELECT questions FROM hunch_rounds WHERE project_id = ? ORDER BY rowid')
      .all(projectId)
      .flatMap((row) => JSON.parse(String(row['questions'])) as StoredHunch[])
      .filter((hunch): hunch is AnsweredHunch => typeof hunch.answer === 'string');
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
    this.db.exec("UPDATE hunch_rounds SET questions = '[]'");
    // O WAL também guarda o texto. Com outro programa lendo o banco, o SQLite não limpa nem dá erro: devolve `busy`.
    return this.db.prepare('PRAGMA wal_checkpoint(TRUNCATE)').get()?.['busy'] === 0;
  }
}
