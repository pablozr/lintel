import type { Database } from '../../../platform/db';
import type { RedactionEntry } from '../domain/redaction';
import type { RedactionStore } from '../ports';

/** Os marcadores na tabela `redactions` do app, fora da pasta do projeto, que pode ir para um git remoto. */
export class SqliteRedactionStore implements RedactionStore {
  constructor(
    private readonly db: Database,
    readonly names: RedactionStore['names'],
  ) {}

  entries(projectId: string): RedactionEntry[] {
    return this.db
      .prepare('SELECT marker, entity, value FROM redactions WHERE project_id = ? ORDER BY rowid')
      .all(projectId) as unknown as RedactionEntry[];
  }

  save(projectId: string, entries: readonly RedactionEntry[]): void {
    const insert = this.db.prepare('INSERT OR IGNORE INTO redactions (project_id, marker, entity, value) VALUES (?, ?, ?, ?)');
    for (const { marker, entity, value } of entries) insert.run(projectId, marker, entity, value);
  }
}
