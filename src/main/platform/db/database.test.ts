import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { openDatabase } from './database';
import { migrations } from './migrations';

const dirs: string[] = [];
afterEach(() => dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })));

describe('openDatabase', () => {
  it('aplica as migrations uma vez só e guarda a versão no arquivo', () => {
    const dir = mkdtempSync(join(tmpdir(), 'lintel-db-'));
    dirs.push(dir);
    const file = join(dir, 'sub', 'lintel.sqlite');

    const first = openDatabase(file);
    first.prepare("INSERT INTO projects (id, name, dir, created_at) VALUES ('a', 'A', 'C:/a', 'x')").run();
    first.close();

    const second = openDatabase(file);
    expect(second.prepare('PRAGMA user_version').get()).toEqual({ user_version: migrations.length });
    expect(second.prepare('SELECT count(*) AS n FROM projects').get()).toEqual({ n: 1 });
    second.close();
  });
});
