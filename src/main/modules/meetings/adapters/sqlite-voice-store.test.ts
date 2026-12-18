import { describe, expect, it } from 'vitest';
import { SqliteVoiceStore } from './sqlite-voice-store';

describe('SqliteVoiceStore', () => {
  it('guarda os centroides da reunião em float32 e troca todos de uma vez', () => {
    const store = new SqliteVoiceStore(':memory:');
    store.saveClusters('c:/p#r1', [
      { speaker: 'sistema:0', channel: 'sistema', centroid: [0.5, -0.25, 1] },
      { speaker: 'sistema:1', channel: 'sistema', centroid: [0, 1, 0] },
    ]);
    expect(store.clusters('c:/p#r1')).toEqual([
      { speaker: 'sistema:0', channel: 'sistema', centroid: [0.5, -0.25, 1] },
      { speaker: 'sistema:1', channel: 'sistema', centroid: [0, 1, 0] },
    ]);
    store.saveClusters('c:/p#r1', [{ speaker: 'mic:0', channel: 'microfone', centroid: [1] }]);
    expect(store.clusters('c:/p#r1').map((c) => c.speaker)).toEqual(['mic:0']);
    expect(store.clusters('c:/p#outra')).toEqual([]);
  });

  it('uma voz por pessoa e por canal: o mesmo nome sem caixa nem acento atualiza a que existe', () => {
    const store = new SqliteVoiceStore(':memory:');
    const at = '2026-12-18T10:00:00.000Z';
    store.saveVoice({ name: 'João', channel: 'sistema', centroid: [1, 0], meetings: 1, updatedAt: at });
    store.saveVoice({ name: 'João', channel: 'microfone', centroid: [0, 1], meetings: 1, updatedAt: at });
    store.saveVoice({ name: 'joao ', channel: 'sistema', centroid: [0.5, 0.5], meetings: 2, updatedAt: at });

    const voices = store.voices();
    expect(voices.map((v) => [v.name, v.channel, v.meetings, v.centroid])).toEqual([
      ['João', 'microfone', 1, [0, 1]],
      ['joao ', 'sistema', 2, [0.5, 0.5]],
    ]);
    store.deleteVoice(voices[0]!.id);
    expect(store.voices().map((v) => v.channel)).toEqual(['sistema']);
  });
});
