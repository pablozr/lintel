import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SettingsFile } from './settings-file';

let dir: string;
const defaults = { defaultRoot: 'C:/Lintel', knownRoots: [] };

beforeEach(() => (dir = mkdtempSync(join(tmpdir(), 'lintel-settings-'))));
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('SettingsFile', () => {
  it('usa os padrões sem arquivo e grava o que mudou', () => {
    const file = join(dir, 'settings.json');
    expect(new SettingsFile(file, defaults).get()).toEqual(defaults);
    new SettingsFile(file, defaults).update({ defaultRoot: 'D:/Projetos', knownRoots: ['D:/Projetos'] });
    expect(new SettingsFile(file, defaults).get()).toEqual({ defaultRoot: 'D:/Projetos', knownRoots: ['D:/Projetos'] });
  });

  it('volta aos padrões se o JSON estiver quebrado', () => {
    const file = join(dir, 'settings.json');
    writeFileSync(file, '{ quebrado');
    expect(new SettingsFile(file, defaults).get()).toEqual(defaults);
  });
});
