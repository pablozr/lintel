import type { Clock, IdGenerator } from './clock';
import type { ProjectIndex } from './project-index';
import type { ProjectRoots } from './project-roots';
import type { ProjectStore } from './project-store';

export type * from './clock';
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
}
