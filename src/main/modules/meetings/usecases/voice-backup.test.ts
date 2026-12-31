import { beforeEach, describe, expect, it } from 'vitest';
import { FakeDiarizer } from '../adapters/fake-diarizer';
import { MemoryVoiceStore } from '../adapters/memory-voice-store';
import { ScryptVoiceVault } from '../adapters/scrypt-voice-vault';
import type { MeetingsDeps } from '../ports';
import { backUpVoices } from './back-up-voices';
import { restoreVoices } from './restore-voices';

const PASSWORD = 'uma senha comprida';
let files: Map<string, Uint8Array>;

function machine(): MeetingsDeps {
  const part: Partial<MeetingsDeps> = {
    voices: new MemoryVoiceStore(),
    voiceVault: new ScryptVoiceVault(),
    diarizer: new FakeDiarizer(),
    clock: { now: () => new Date('2026-12-25T14:30:00.000Z') },
    voiceFile: {
      chooseTarget: async (name) => name,
      chooseSource: async () => [...files.keys()][0] ?? null,
      write: async (path, bytes) => void files.set(path, bytes),
      read: async (path) => files.get(path)!,
    },
  };
  return part as MeetingsDeps;
}

const ana = { name: 'Ana Souza', channel: 'sistema', model: 'm1', centroid: [0.25, -0.5, 1], meetings: 3, updatedAt: '2026-12-20T00:00:00.000Z' } as const;
const voice = (over: Partial<Parameters<MeetingsDeps['voices']['saveVoice']>[0]> = {}) => ({ ...ana, centroid: [...ana.centroid], ...over });

beforeEach(() => {
  files = new Map();
});

describe('cópia das vozes', () => {
  it('sai cifrada e volta igual em outra máquina', async () => {
    const here = machine();
    here.voices.saveVoice(voice());
    expect(await backUpVoices(here, PASSWORD)).toBe('vozes 2026-12-25.lintelvozes');
    const text = Buffer.from([...files.values()][0]!).toString('utf8');
    // Com o espaço, o nome não aparece por sorte no base64 cifrado, como 'Ana' já apareceu.
    const data = Buffer.from(JSON.parse(text).dados, 'base64').toString('utf8');
    for (const plain of [text, data]) {
      expect(plain).not.toContain('Ana Souza');
      expect(plain).not.toContain('centroid');
    }

    const there = machine();
    expect(await restoreVoices(there, PASSWORD)).toMatchObject({ restored: 1, kept: 0, voices: [{ name: 'Ana Souza', meetings: 3 }] });
    expect(there.voices.voices()[0]).toMatchObject(voice());
  });

  it('recusa senha errada, arquivo mexido e senha curta', async () => {
    const here = machine();
    here.voices.saveVoice(voice());
    await expect(backUpVoices(here, 'curta')).rejects.toThrow('pelo menos 10');
    await backUpVoices(here, PASSWORD);
    await expect(restoreVoices(machine(), 'outra senha comprida')).rejects.toThrow('Senha errada');

    const [name, bytes] = [...files][0]!;
    const sealed = JSON.parse(Buffer.from(bytes).toString('utf8'));
    const data = Buffer.from(sealed.dados, 'base64');
    data[0]! ^= 1;
    files.set(name, Buffer.from(JSON.stringify({ ...sealed, dados: data.toString('base64') })));
    await expect(restoreVoices(machine(), PASSWORD)).rejects.toThrow('alterado');
  });

  it('entre a voz da cópia e a daqui, fica a mais nova', async () => {
    const here = machine();
    here.voices.saveVoice(voice());
    here.voices.saveVoice(voice({ name: 'Bruno' }));
    await backUpVoices(here, PASSWORD);

    const there = machine();
    there.voices.saveVoice(voice({ name: 'ana souza', centroid: [9, 9, 9], updatedAt: '2026-12-24T00:00:00.000Z' }));
    there.voices.saveVoice(voice({ name: 'Bruno', centroid: [9, 9, 9], updatedAt: '2026-01-01T00:00:00.000Z' }));
    expect(await restoreVoices(there, PASSWORD)).toMatchObject({ restored: 1, kept: 1 });
    const centroids = Object.fromEntries(there.voices.voices().map((v) => [v.name, v.centroid]));
    expect(centroids).toEqual({ 'ana souza': [9, 9, 9], Bruno: [0.25, -0.5, 1] });
  });

  it('sem voz salva ou com o seletor cancelado, não grava nada', async () => {
    const here = machine();
    await expect(backUpVoices(here, PASSWORD)).rejects.toThrow('Não há voz');
    here.voices.saveVoice(voice());
    here.voiceFile.chooseTarget = async () => null;
    expect(await backUpVoices(here, PASSWORD)).toBeNull();
    expect(await restoreVoices(here, PASSWORD)).toBeNull();
    expect(files.size).toBe(0);
  });
});
