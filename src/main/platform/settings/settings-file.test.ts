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
  whisper: null,
  denoise: false,
  detectCalls: false,
  hunches: false,
  agentAccess: { projects: [], acceptedAt: null },
  codeLinks: {},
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

  it('só liga o aviso de chamada com um booleano', () => {
    const file = join(dir, 'settings.json');
    writeFileSync(file, JSON.stringify({ detectCalls: 'sim' }));
    expect(new SettingsFile(file, defaults).get().detectCalls).toBe(false);
    writeFileSync(file, JSON.stringify({ detectCalls: true }));
    expect(new SettingsFile(file, defaults).get().detectCalls).toBe(true);
  });

  it('ignora um tema desconhecido', () => {
    const file = join(dir, 'settings.json');
    writeFileSync(file, JSON.stringify({ appearance: { theme: 'roxo', materials: false } }));
    expect(new SettingsFile(file, defaults).get().appearance).toEqual(defaults.appearance);
  });

  it('guarda o benchmark do Whisper e descarta medidas que não são número', () => {
    const file = join(dir, 'settings.json');
    const whisper = { model: 'turbo', live: false, rtf: { small: 0.24, turbo: 0.7 }, measuredAt: '2026-12-17T21:00:00.000Z' };
    new SettingsFile(file, defaults).update({ whisper });
    expect(new SettingsFile(file, defaults).get().whisper).toEqual(whisper);
    writeFileSync(file, JSON.stringify({ whisper: { ...whisper, rtf: { small: 'rápido', turbo: 0.7 } } }));
    expect(new SettingsFile(file, defaults).get().whisper?.rtf).toEqual({ turbo: 0.7 });
    writeFileSync(file, JSON.stringify({ whisper: { live: true } }));
    expect(new SettingsFile(file, defaults).get().whisper).toBeNull();
  });

  it('volta aos padrões se o JSON estiver quebrado', () => {
    const file = join(dir, 'settings.json');
    writeFileSync(file, '{ quebrado');
    expect(new SettingsFile(file, defaults).get()).toEqual(defaults);
  });

  it('da ligação com um repositório, só volta o que tem caminho e aceite bem formado', () => {
    const file = join(dir, 'settings.json');
    writeFileSync(
      file,
      JSON.stringify({
        codeLinks: {
          p1: { path: 'C:\\codigo\\loja', consents: { claude: { acceptedAt: '2026-12-30', version: 1 }, codex: 'sim' } },
          p2: { consents: {} },
          p3: 'C:\\x',
        },
      }),
    );
    expect(new SettingsFile(file, defaults).get().codeLinks).toEqual({
      p1: { path: 'C:\\codigo\\loja', consents: { claude: { acceptedAt: '2026-12-30', version: 1 } } },
    });
  });
});
