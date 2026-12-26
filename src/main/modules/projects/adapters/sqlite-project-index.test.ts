import { expect, it } from 'vitest';
import { openDatabase } from '../../../platform/db';
import { SqliteProjectIndex } from './sqlite-project-index';

it('lista as pastas na ordem dos projetos, inclusive arquivados e repetições, sem consultar etapas', () => {
  const db = openDatabase(':memory:');
  try {
    const index = new SqliteProjectIndex(db);
    expect(index.listDirs()).toEqual([]);
    index.upsert({ id: '1', name: 'B', dir: '/b', createdAt: '2026-01-02', archived: true });
    index.upsert({ id: '2', name: 'A', dir: '/a', createdAt: '2026-01-02', archived: false });
    index.upsert({ id: '3', name: 'Z', dir: '/z', createdAt: '2026-01-01', archived: false });
    index.upsert({ id: '4', name: 'C', dir: '/a', createdAt: '2026-01-02', archived: false });

    db.exec('DROP TABLE stages');
    expect(index.listDirs()).toEqual(['/z', '/a', '/b', '/a']);
  } finally {
    db.close();
  }
});
