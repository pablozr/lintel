import { nameKey } from '../domain/speakers';
import type { SpeakerCluster, StoredVoice, VoiceStore } from '../ports';

/** As vozes na memória, para os testes. */
export class MemoryVoiceStore implements VoiceStore {
  private readonly meetings = new Map<string, SpeakerCluster[]>();
  private list: StoredVoice[] = [];
  private nextId = 1;

  saveClusters(meeting: string, clusters: readonly SpeakerCluster[]): void {
    this.meetings.set(meeting, clusters.map((c) => ({ ...c, centroid: [...c.centroid] })));
  }

  clusters(meeting: string): SpeakerCluster[] {
    return (this.meetings.get(meeting) ?? []).map((c) => ({ ...c, centroid: [...c.centroid] }));
  }

  voices(): StoredVoice[] {
    return this.list.map((v) => ({ ...v, centroid: [...v.centroid] }));
  }

  saveVoice(voice: Omit<StoredVoice, 'id'>): void {
    const existing = this.list.find((v) => v.channel === voice.channel && nameKey(v.name) === nameKey(voice.name));
    if (existing) Object.assign(existing, { ...voice, centroid: [...voice.centroid] });
    else this.list.push({ ...voice, id: String(this.nextId++), centroid: [...voice.centroid] });
  }

  deleteVoice(id: string): void {
    this.list = this.list.filter((v) => v.id !== id);
  }

  atomic(run: () => void): void {
    const before = this.voices();
    try {
      run();
    } catch (error) {
      this.list = before;
      throw error;
    }
  }
}
