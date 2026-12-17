import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SettingsFile, type AppSettings } from './settings-file';

let dir: string;
const defaults: AppSettings = {
  defaultRoot: 'C:/Lintel',
  knownRoots: [],
  defaultProvider: 'claude',
  stageProviders: {},
  consents: {},
  recording: { mode: 'online', micId: null, headphones: false },
  appearance: { theme: 'sistema', materials: true },
};

beforeEach(() => (dir = mkdtempSync(join(tmpdir(), 'lintel-settings-'))));
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('SettingsFile', () => {
  it('usa os padrões sem arquivo e grava o que mudou', () => {
    const file = join(dir, 'settings.json');
    expect(new SettingsFile(file, defaults).get()).toEqual(defaults);
    new SettingsFile(file, defaults).update({ defaultRoot: 'D:/Projetos', knownRoots: ['D:/Projetos'] });
    expect(new SettingsFile(file, defaults).get()).toEqual({ ...defaults, defaultRoot: 'D:/Projetos', knownRoots: ['D:/Projetos'] });
  });

  it('guarda provedores e aceites, e ignora valores desconhecidos', () => {
    const file = join(dir, 'settings.json');
    writeFileSync(
      file,
      JSON.stringify({
        defaultProvider: 'opencode',
        stageProviders: { ata: 'codex', requisitos: 'gpt' },
        consents: { claude: { acceptedAt: '2026-12-17', version: 1 }, codex: { version: 'x' } },
        appearance: { theme: 'escuro', materials: false },
      }),
    );
    expect(new SettingsFile(file, defaults).get()).toEqual({
      ...defaults,
      defaultProvider: 'opencode',
      stageProviders: { ata: 'codex' },
      consents: { claude: { acceptedAt: '2026-12-17', version: 1 } },
      appearance: { theme: 'escuro', materials: false },
    });
  });

  it('ignora um tema desconhecido', () => {
    const file = join(dir, 'settings.json');
    writeFileSync(file, JSON.stringify({ appearance: { theme: 'roxo', materials: false } }));
    expect(new SettingsFile(file, defaults).get().appearance).toEqual(defaults.appearance);
  });

  it('volta aos padrões se o JSON estiver quebrado', () => {
    const file = join(dir, 'settings.json');
    writeFileSync(file, '{ quebrado');
    expect(new SettingsFile(file, defaults).get()).toEqual(defaults);
  });
});
