import type { Clock, IdGenerator } from './clock';
import type { ProjectBackup } from './project-backup';
import type { ProjectIndex } from './project-index';
import type { ProjectRoots } from './project-roots';
import type { ProjectStore } from './project-store';

export type * from './clock';
export type * from './project-backup';
export type * from './project-index';
export type * from './project-roots';
export type * from './project-store';

/** O que os casos de uso de projects recebem. Montado no container do app. */
export interface ProjectsDeps {
  store: ProjectStore;
  index: ProjectIndex;
  roots: ProjectRoots;
  clock: Clock;
  ids: IdGenerator;
  backup: ProjectBackup;
  /** Por que o projeto não pode ser copiado agora (gravando, agente escrevendo), ou null se pode. */
  busy(projectId: string): Promise<string | null>;
  /** Há uma execução do agente na fila ou rodando em alguma etapa. */
  agentActive(projectId: string): boolean;
}
