import type { AppApi } from './app.contract';
import type { ArtifactsApi } from './artifacts.contract';
import type { CodeApi } from './code.contract';
import type { DraftsApi } from './drafts.contract';
import type { HunchApi } from './hunch.contract';
import type { JobsApi } from './jobs.contract';
import type { MeetingsApi } from './meetings.contract';
import type { MiniApi } from './mini.contract';
import type { ProjectsApi } from './projects.contract';
import type { SearchApi } from './search.contract';
import type { SettingsApi } from './settings.contract';
import type { WorkflowApi } from './workflow.contract';

export * from './app.contract';
export * from './artifacts.contract';
export * from './code.contract';
export * from './drafts.contract';
export * from './hunch.contract';
export * from './jobs.contract';
export * from './meetings.contract';
export * from './mini.contract';
export * from './projects.contract';
export * from './search.contract';
export * from './settings.contract';
export * from './workflow.contract';

/** Tudo o que o renderer pode pedir ao main. Exposto pelo preload como `window.api`. */
export interface LintelApi {
  app: AppApi;
  projects: ProjectsApi;
  settings: SettingsApi;
  jobs: JobsApi;
  workflow: WorkflowApi;
  meetings: MeetingsApi;
  artifacts: ArtifactsApi;
  mini: MiniApi;
  search: SearchApi;
  code: CodeApi;
  hunch: HunchApi;
  drafts: DraftsApi;
}
