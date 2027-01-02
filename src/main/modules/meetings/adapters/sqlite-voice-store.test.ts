import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { openDatabase } from '../../../platform/db';
import { SqliteVoiceStore, voiceMigrations } from './sqlite-voice-store';

describe('SqliteVoiceStore', () => {
  it('guarda os centroides da reunião em float32 e troca todos de uma vez', () => {
    const store = new SqliteVoiceStore(':memory:');
    store.saveClusters('c:/p#r1', [
      { speaker: 'sistema:0', channel: 'sistema', model: 'm', centroid: [0.5, -0.25, 1] },
      { speaker: 'sistema:1', channel: 'sistema', model: 'm', centroid: [0, 1, 0] },
    ]);
    expect(store.clusters('c:/p#r1')).toEqual([
      { speaker: 'sistema:0', channel: 'sistema', model: 'm', centroid: [0.5, -0.25, 1] },
      { speaker: 'sistema:1', channel: 'sistema', model: 'm', centroid: [0, 1, 0] },
    ]);
    store.saveClusters('c:/p#r1', [{ speaker: 'mic:0', channel: 'microfone', model: 'm', centroid: [1] }]);
    expect(store.clusters('c:/p#r1').map((c) => c.speaker)).toEqual(['mic:0']);
    expect(store.clusters('c:/p#outra')).toEqual([]);
  });

  it('uma voz por pessoa e por canal: o mesmo nome sem caixa nem acento atualiza a que existe', () => {
    const store = new SqliteVoiceStore(':memory:');
    const at = '2026-12-18T10:00:00.000Z';
    store.saveVoice({ name: 'João', channel: 'sistema', model: 'm', centroid: [1, 0], meetings: 1, updatedAt: at });
    store.saveVoice({ name: 'João', channel: 'microfone', model: 'm', centroid: [0, 1], meetings: 1, updatedAt: at });
    store.saveVoice({ name: 'joao ', channel: 'sistema', model: 'novo', centroid: [0.5, 0.5], meetings: 2, updatedAt: at });

    const voices = store.voices();
    expect(voices.map((v) => [v.name, v.channel, v.model, v.meetings, v.centroid])).toEqual([
      ['João', 'microfone', 'm', 1, [0, 1]],
      ['joao ', 'sistema', 'novo', 2, [0.5, 0.5]],
    ]);
    store.deleteVoice(voices[0]!.id);
    expect(store.voices().map((v) => v.channel)).toEqual(['sistema']);
  });

  it('um erro no meio desfaz tudo o que o pedido gravou, e o próximo pedido grava', () => {
    const store = new SqliteVoiceStore(':memory:');
    const save = (name: string) =>
      store.saveVoice({ name, channel: 'sistema', model: 'm', centroid: [1, 0], meetings: 1, updatedAt: '2026-12-18T10:00:00.000Z' });
    const names = () => store.voices().map((v) => v.name);
    save('Ana');
    expect(() =>
      store.atomic(() => {
        save('Bia');
        throw new Error('segunda voz');
      }),
    ).toThrow('segunda voz');
    expect(names()).toEqual(['Ana']);
    store.atomic(() => {
      save('Bia');
      save('Caio');
    });
    expect(names()).toEqual(['Ana', 'Bia', 'Caio']);
  });

  it('se o SQLite já desfez sozinho, o erro que chega é a causa, não o do ROLLBACK', () => {
    const store = new SqliteVoiceStore(':memory:');
    const { db } = store as unknown as { db: ReturnType<typeof openDatabase> };
    expect(() =>
      store.atomic(() => {
        db.exec('ROLLBACK');
        throw new Error('database or disk is full');
      }),
    ).toThrow('database or disk is full');
  });

  it('as vozes de antes da troca de modelo ficam marcadas como do ERes2Net (ADR-0028)', () => {
    // Sem apagar a pasta: o store não fecha o banco, e o Windows não remove arquivo aberto.
    const dir = mkdtempSync(join(tmpdir(), 'lintel-vozes-'));
    const file = join(dir, 'vozes.sqlite');
    const old = openDatabase(file, voiceMigrations.slice(0, 1));
    old.prepare("INSERT INTO voices VALUES ('1', 'Ana', 'ana', 'sistema', x'0000803f', 1, '2026-12-18')").run();
    old.close();
    expect(new SqliteVoiceStore(file).voices()).toMatchObject([
      { name: 'Ana', model: '3dspeaker_speech_eres2net_base_sv_zh-cn_3dspeaker_16k', centroid: [1] },
    ]);
  });
});
