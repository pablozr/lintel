import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { migrations } from '../../../platform/db/migrations';
import { readSharedProjects } from '../../../platform/settings';
import { SqliteProjectIndex } from '../../projects';
import { SqliteRedactionStore } from '../../workflow';
import { AccessError } from '../domain/result';
import type { AccessSession } from '../ports';
import { FsProjectContent } from './fs-project-content';

/** Os dados do app em modo só leitura: sem migrations e sem criar o banco. */
export function openAppData(userData: string): AccessSession {
  const file = join(userData, 'lintel.sqlite');
  if (!existsSync(file)) throw new AccessError('O banco do Lintel não foi encontrado. Abra o Lintel uma vez e copie o comando de novo.');
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    db.exec('PRAGMA busy_timeout = 3000');
    const version = (db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version;
    if (version !== migrations.length)
      throw new AccessError('O banco do Lintel é de outra versão do app. Abra o Lintel atualizado e reinicie este servidor.');
    const index = new SqliteProjectIndex(db);
    const markers = new SqliteRedactionStore(db, async () => null);
    return {
      shared: () => readSharedProjects(join(userData, 'settings.json')),
      projectDir: (id) => index.get(id)?.dir ?? null,
      content: (dir) => new FsProjectContent(dir),
      markers: (projectId) => markers.entries(projectId),
      close: () => db.close(),
    };
  } catch (error) {
    db.close();
    throw error;
  }
}
