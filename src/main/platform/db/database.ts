import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { migrations as appMigrations } from './migrations';

export type Database = DatabaseSync;

/**
 * Abre (ou cria) o SQLite e aplica as migrations que faltam. O número da última
 * aplicada fica no `user_version` do próprio arquivo. Use ':memory:' nos testes.
 * Outro arquivo, com outras tabelas, passa a lista dele em `migrations`.
 */
export function openDatabase(file: string, migrations: readonly string[] = appMigrations): Database {
  if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  migrate(db, migrations);
  return db;
}

function migrate(db: Database, migrations: readonly string[]): void {
  const { user_version: current } = db.prepare('PRAGMA user_version').get() as { user_version: number };
  migrations.slice(current).forEach((sql, i) => {
    db.exec('BEGIN');
    try {
      db.exec(sql);
      db.exec(`PRAGMA user_version = ${current + i + 1}`);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  });
}
