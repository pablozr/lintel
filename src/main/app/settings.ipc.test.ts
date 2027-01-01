import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';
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
    detectCalls: false,
    hunches: false,
    agentAccess: { projects: [], acceptedAt: null }, codeLinks: {},
  });
  const applied: ThemeChoice[] = [];
  const detected: boolean[] = [];
  const unmuteHunches = vi.fn();
  registerSettingsIpc(ipc, {
    settings,
    applyTheme: (t) => applied.push(t),
    detectCalls: (on) => detected.push(on),
    unmuteHunches,
    chooseFolder: async () => null,
    projects: async () => [{ id: 'p1', name: 'Loja', redacting: false }],
    agentCommand: () => 'comando',
  });
  const invoke = (channel: string, ...args: unknown[]) => handlers.get(channel)?.({}, ...args);
  return { settings, applied, detected, unmuteHunches, invoke };
}

describe('registerSettingsIpc', () => {
  it('grava a aparência e aplica o tema na hora', () => {
    const { settings, applied, invoke } = setup();
    expect(invoke(settingsChannels.setAppearance, { theme: 'claro', materials: false })).toEqual({
      defaultRoot: 'C:/Lintel',
      appearance: { theme: 'claro', materials: false },
      denoise: false,
      detectCalls: false,
      hunches: false,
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

  it('o aviso de chamada vem desligado, liga na hora e recusa o que não é booleano', () => {
    const { settings, detected, invoke } = setup();
    expect(invoke(settingsChannels.get)).toMatchObject({ detectCalls: false });
    expect(invoke(settingsChannels.setDetectCalls, true)).toMatchObject({ detectCalls: true });
    expect(settings.get().detectCalls).toBe(true);
    expect(detected).toEqual([true]);
    expect(() => invoke(settingsChannels.setDetectCalls, 'sim')).toThrow('Aviso de chamada inválido.');
    expect(detected).toEqual([true]);
  });

  it('o palpite vem desligado; só ligar volta a perguntar nos projetos silenciados', () => {
    const { settings, unmuteHunches, invoke } = setup();
    expect(invoke(settingsChannels.get)).toMatchObject({ hunches: false });
    expect(invoke(settingsChannels.setHunches, false)).toMatchObject({ hunches: false });
    expect(unmuteHunches).not.toHaveBeenCalled();
    expect(invoke(settingsChannels.setHunches, true)).toMatchObject({ hunches: true });
    expect(settings.get().hunches).toBe(true);
    expect(unmuteHunches).toHaveBeenCalledOnce();
    expect(() => invoke(settingsChannels.setHunches, 'sim')).toThrow('Palpite inválido.');
  });

  it('só libera um projeto que existe e depois de o aviso ser aceito', async () => {
    const { settings, invoke } = setup();
    expect(await invoke(settingsChannels.agentAccess)).toEqual({
      noticeAccepted: false,
      command: 'comando',
      projects: [{ id: 'p1', name: 'Loja', redacting: false, shared: false }],
    });
    await expect(invoke(settingsChannels.setAgentAccess, 'p1', true)).rejects.toThrow('Aceite o aviso');
    await invoke(settingsChannels.acceptAgentNotice);
    await expect(invoke(settingsChannels.setAgentAccess, 'outro', true)).rejects.toThrow('Projeto não encontrado.');
    await expect(invoke(settingsChannels.setAgentAccess, 'p1', 'sim')).rejects.toThrow('Liberação inválida.');
    expect(settings.get().agentAccess.projects).toEqual([]);

    await invoke(settingsChannels.setAgentAccess, 'p1', true);
    expect(settings.get().agentAccess.projects).toEqual(['p1']);
    await invoke(settingsChannels.setAgentAccess, 'p1', false);
    expect(settings.get().agentAccess.projects).toEqual([]);
  });
});
