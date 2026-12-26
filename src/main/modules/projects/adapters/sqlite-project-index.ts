import { STAGES, type StageStatus } from '../../../../shared/contracts';
import type { Database } from '../../../platform/db';
import { initialStageStatuses, type Project, type StageStatuses } from '../domain/project';
import type { IndexedProject, ProjectIndex } from '../ports';

interface ProjectRow {
  id: string;
  name: string;
  dir: string;
  created_at: string;
  archived: number;
}

/** O índice de projetos e etapas nas tabelas `projects` e `stages`. */
export class SqliteProjectIndex implements ProjectIndex {
  constructor(private readonly db: Database) {}

  list(): IndexedProject[] {
    const rows = this.db.prepare('SELECT * FROM projects ORDER BY created_at, name').all() as unknown as ProjectRow[];
    return rows.map((row) => this.withStages(row));
  }

  listDirs(): string[] {
    const rows = this.db.prepare('SELECT dir FROM projects ORDER BY created_at, name').all();
    return rows.map((row) => row['dir'] as string);
  }

  get(id: string): IndexedProject | null {
    const row = this.db.prepare('SELECT * FROM projects WHERE id = ?').get(id) as unknown as ProjectRow | undefined;
    return row ? this.withStages(row) : null;
  }

  upsert(project: Project, stages?: StageStatuses): IndexedProject {
    this.db.exec('BEGIN');
    try {
      this.save(project, stages);
      const saved = this.get(project.id)!;
      this.db.exec('COMMIT');
      return saved;
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }

  private save(project: Project, stages?: StageStatuses): void {
    this.db
      .prepare(
        `INSERT INTO projects (id, name, dir, created_at, archived) VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET name = excluded.name, dir = excluded.dir,
           created_at = excluded.created_at, archived = excluded.archived`,
      )
      .run(project.id, project.name, project.dir, project.createdAt, project.archived ? 1 : 0);
    const insertStage = this.db.prepare('INSERT OR IGNORE INTO stages (project_id, stage) VALUES (?, ?)');
    for (const stage of STAGES) insertStage.run(project.id, stage.id);
    if (!stages) return;
    const update = this.db.prepare('UPDATE stages SET status = ? WHERE project_id = ? AND stage = ?');
    for (const stage of STAGES) update.run(stages[stage.id], project.id, stage.id);
  }

  count(): number {
    return (this.db.prepare('SELECT count(*) AS n FROM projects').get() as { n: number }).n;
  }

  private withStages(row: ProjectRow): IndexedProject {
    const stages = initialStageStatuses();
    const rows = this.db.prepare('SELECT stage, status FROM stages WHERE project_id = ?').all(row.id) as unknown as {
      stage: keyof typeof stages;
      status: StageStatus;
    }[];
    for (const { stage, status } of rows) if (stage in stages) stages[stage] = status;
    return { id: row.id, name: row.name, dir: row.dir, createdAt: row.created_at, archived: row.archived === 1, stages };
  }
}
