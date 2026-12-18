import { randomUUID } from 'node:crypto';
import type { VoiceChannel } from '../../../../shared/contracts';
import { openDatabase, type Database } from '../../../platform/db';
import { nameKey } from '../domain/speakers';
import type { SpeakerCluster, StoredVoice, VoiceStore } from '../ports';

/**
 * As vozes ficam num arquivo próprio, separado do lintel.sqlite: é dado biométrico (ADR-0018),
 * e apagar o arquivo apaga todas sem tocar em projetos e jobs.
 */
export const voiceMigrations: string[] = [
  `
  CREATE TABLE voices (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    name_key TEXT NOT NULL,
    channel TEXT NOT NULL,
    centroid BLOB NOT NULL,
    meetings INTEGER NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE (name_key, channel)
  );
  CREATE TABLE clusters (
    meeting TEXT NOT NULL,
    speaker TEXT NOT NULL,
    channel TEXT NOT NULL,
    centroid BLOB NOT NULL,
    PRIMARY KEY (meeting, speaker)
  );
  `,
];

interface VoiceRow {
  id: string;
  name: string;
  channel: VoiceChannel;
  centroid: Uint8Array;
  meetings: number;
  updated_at: string;
}

interface ClusterRow {
  speaker: string;
  channel: VoiceChannel;
  centroid: Uint8Array;
}

function toBlob(vector: readonly number[]): Uint8Array {
  return new Uint8Array(Float32Array.from(vector).buffer);
}

function fromBlob(blob: Uint8Array): number[] {
  // Copia antes de ler como float: o buffer do SQLite pode não estar alinhado em 4 bytes.
  return Array.from(new Float32Array(Uint8Array.from(blob).buffer));
}

export class SqliteVoiceStore implements VoiceStore {
  private readonly db: Database;

  /** `file` é o vozes.sqlite em userData, ou ':memory:' nos testes. */
  constructor(file: string) {
    this.db = openDatabase(file, voiceMigrations);
  }

  saveClusters(meeting: string, clusters: readonly SpeakerCluster[]): void {
    const insert = this.db.prepare('INSERT INTO clusters (meeting, speaker, channel, centroid) VALUES (?, ?, ?, ?)');
    this.db.exec('BEGIN');
    try {
      this.db.prepare('DELETE FROM clusters WHERE meeting = ?').run(meeting);
      for (const c of clusters) insert.run(meeting, c.speaker, c.channel, toBlob(c.centroid));
      this.db.exec('COMMIT');
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }

  clusters(meeting: string): SpeakerCluster[] {
    const rows = this.db
      .prepare('SELECT speaker, channel, centroid FROM clusters WHERE meeting = ? ORDER BY rowid')
      .all(meeting) as unknown as ClusterRow[];
    return rows.map((r) => ({ speaker: r.speaker, channel: r.channel, centroid: fromBlob(r.centroid) }));
  }

  voices(): StoredVoice[] {
    const rows = this.db
      .prepare('SELECT id, name, channel, centroid, meetings, updated_at FROM voices ORDER BY name_key, channel')
      .all() as unknown as VoiceRow[];
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      channel: r.channel,
      centroid: fromBlob(r.centroid),
      meetings: r.meetings,
      updatedAt: r.updated_at,
    }));
  }

  saveVoice(voice: { name: string; channel: VoiceChannel; centroid: number[]; meetings: number; updatedAt: string }): void {
    this.db
      .prepare(
        `INSERT INTO voices (id, name, name_key, channel, centroid, meetings, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (name_key, channel) DO UPDATE SET
           name = excluded.name, centroid = excluded.centroid, meetings = excluded.meetings, updated_at = excluded.updated_at`,
      )
      .run(randomUUID(), voice.name, nameKey(voice.name), voice.channel, toBlob(voice.centroid), voice.meetings, voice.updatedAt);
  }

  deleteVoice(id: string): void {
    this.db.prepare('DELETE FROM voices WHERE id = ?').run(id);
  }
}
