import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, describe, expect, it } from 'vitest';
import { settingsChannels, type ThemeChoice } from '../../shared/contracts';
import type { IpcRegistry } from '../platform/ipc';
import { SettingsFile } from '../platform/settings';
import { registerSettingsIpc } from './settings.ipc';

const dir = mkdtempSync(join(tmpdir(), 'lintel-settings-ipc-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
afterEach(() => rmSync(join(dir, 'settings.json'), { force: true }));

function setup() {
  const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>();
  const ipc: IpcRegistry = { handle: (channel, listener) => void handlers.set(channel, listener) };
  const settings = new SettingsFile(join(dir, 'settings.json'), {
    defaultRoot: 'C:/Lintel',
    knownRoots: [],
    defaultProvider: 'claude',
    stageProviders: {},
    consents: {},
    recording: { mode: 'online', micId: null, headphones: false },
    appearance: { theme: 'sistema', materials: true },
    whisper: null,
    denoise: false,
    gpu: false,
  });
  const applied: ThemeChoice[] = [];
  registerSettingsIpc(ipc, { settings, applyTheme: (t) => applied.push(t), chooseFolder: async () => null });
  const invoke = (channel: string, ...args: unknown[]) => handlers.get(channel)?.({}, ...args);
  return { settings, applied, invoke };
}

describe('registerSettingsIpc', () => {
  it('grava a aparência e aplica o tema na hora', () => {
    const { settings, applied, invoke } = setup();
    expect(invoke(settingsChannels.setAppearance, { theme: 'claro', materials: false })).toEqual({
      defaultRoot: 'C:/Lintel',
      appearance: { theme: 'claro', materials: false },
      denoise: false,
      gpu: false,
    });
    expect(settings.get().appearance).toEqual({ theme: 'claro', materials: false });
    expect(applied).toEqual(['claro']);
  });

  it('recusa um tema desconhecido', () => {
    const { applied, invoke } = setup();
    expect(() => invoke(settingsChannels.setAppearance, { theme: 'roxo', materials: true })).toThrow('Aparência inválida.');
    expect(applied).toEqual([]);
  });

  it('liga a redução de ruído e recusa o que não é booleano', () => {
    const { settings, invoke } = setup();
    expect(invoke(settingsChannels.setDenoise, true)).toMatchObject({ denoise: true });
    expect(settings.get().denoise).toBe(true);
    expect(() => invoke(settingsChannels.setDenoise, 'sim')).toThrow('Redução de ruído inválida.');
  });

  it('liga a placa de vídeo e recusa o que não é booleano', () => {
    const { settings, invoke } = setup();
    expect(invoke(settingsChannels.setGpu, true)).toMatchObject({ gpu: true });
    expect(settings.get().gpu).toBe(true);
    expect(() => invoke(settingsChannels.setGpu, 1)).toThrow('Uso da placa de vídeo inválido.');
  });
});
