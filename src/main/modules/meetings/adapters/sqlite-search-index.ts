import type { Database } from '../../../platform/db';
import type { FoundLine, IndexedMeeting, MeetingKey, MeetingLines, SearchCriteria, SearchIndex } from '../ports/search';

/** Cada palavra entre aspas é texto puro para o FTS5; o `*` de fora aceita o resto da palavra. */
const match = (terms: readonly string[]) => terms.map((term) => `"${term.replaceAll('"', '""')}"*`).join(' ');

/** As tabelas `search_meetings` e `search_lines`, com o FTS5 `search_text` sobre as falas. */
export class SqliteSearchIndex implements SearchIndex {
  /** O texto apagado ainda pode estar no WAL. Começa assim porque uma queda pode ter vindo antes do `flush`. */
  private erased = true;

  constructor(private readonly db: Database) {
    // Fala apagada não pode continuar legível nas páginas livres do arquivo.
    db.exec('PRAGMA secure_delete = ON');
  }

  meetings(): IndexedMeeting[] {
    return this.db
      .prepare('SELECT project_id AS projectId, meeting_id AS meetingId, signature FROM search_meetings')
      .all() as unknown as IndexedMeeting[];
  }

  replace(meeting: IndexedMeeting, content: MeetingLines): void {
    this.transaction(() => {
      if (this.delete(meeting)) this.erased = true;
      const { lastInsertRowid } = this.db
        .prepare('INSERT INTO search_meetings (project_id, meeting_id, signature, started_at) VALUES (?, ?, ?, ?)')
        .run(meeting.projectId, meeting.meetingId, meeting.signature, content.startedAt);
      const insert = this.db.prepare('INSERT INTO search_lines (meeting, speaker, start_ms, text) VALUES (?, ?, ?, ?)');
      for (const line of content.lines) insert.run(lastInsertRowid, line.speaker, line.startMs, line.text);
    });
  }

  remove(meeting: MeetingKey): void {
    this.transaction(() => {
      if (this.delete(meeting)) this.erased = true;
    });
  }

  flush(): void {
    if (!this.erased) return;
    try {
      // Com outro programa lendo o banco, o SQLite não limpa nem dá erro: devolve `busy`, e fica para a próxima.
      this.erased = this.db.prepare('PRAGMA wal_checkpoint(TRUNCATE)').get()?.['busy'] !== 0;
    } catch (error) {
      // A limpeza que falha não pode levar a busca junto.
      console.error('Limpar o texto apagado da busca:', error);
    }
  }

  find({ terms, speaker, from, until, limit }: SearchCriteria): FoundLine[] {
    const where: string[] = [];
    const values: (string | number)[] = [];
    const add = (condition: string, value: string | null) => {
      if (value === null) return;
      where.push(condition);
      values.push(value);
    };
    add('search_text MATCH ?', terms.length ? match(terms) : null);
    add('l.speaker = ?', speaker);
    add('m.started_at >= ?', from);
    add('m.started_at < ?', until);
    const source = terms.length ? 'search_text JOIN search_lines l ON l.id = search_text.rowid' : 'search_lines l';
    const columns = 'm.project_id AS projectId, m.meeting_id AS meetingId, m.started_at AS startedAt, l.speaker, l.start_ms AS startMs, l.text';
    const sql = `SELECT ${columns} FROM ${source} JOIN search_meetings m ON m.id = l.meeting
      ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY m.started_at DESC, m.id, l.start_ms LIMIT ?`;
    return this.db.prepare(sql).all(...values, limit) as unknown as FoundLine[];
  }

  speakers(): string[] {
    const rows = this.db.prepare('SELECT DISTINCT speaker FROM search_lines').all();
    return rows.map((row) => row['speaker'] as string).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }

  /** Se havia falas. */
  private delete({ projectId, meetingId }: MeetingKey): boolean {
    const where = 'project_id = ? AND meeting_id = ?';
    const { changes } = this.db
      .prepare(`DELETE FROM search_lines WHERE meeting IN (SELECT id FROM search_meetings WHERE ${where})`)
      .run(projectId, meetingId);
    this.db.prepare(`DELETE FROM search_meetings WHERE ${where}`).run(projectId, meetingId);
    return Number(changes) > 0;
  }

  private transaction(work: () => void): void {
    this.db.exec('BEGIN');
    try {
      work();
      this.db.exec('COMMIT');
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }
}
