import type { Project, StageStatuses } from '../domain/project';

export interface IndexedProject extends Project {
  stages: StageStatuses;
}

/** O índice no SQLite. Tudo nele se reconstrói a partir das pastas (ADR-0008). */
export interface ProjectIndex {
  list(): IndexedProject[];
  get(id: string): IndexedProject | null;
  /** Grava o projeto. As etapas que ainda não existem entram como "não iniciada". */
  upsert(project: Project): IndexedProject;
  count(): number;
  /** Grava o estado das etapas, calculado das pastas (ADR-0008). */
  setStages(id: string, stages: StageStatuses): IndexedProject;
}
