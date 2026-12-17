export const jobsChannels = {
  list: 'jobs:list',
  retry: 'jobs:retry',
} as const;

export type JobState = 'na-fila' | 'rodando' | 'pausado' | 'falhou' | 'pronto';

export interface JobSummary {
  id: string;
  type: string;
  state: JobState;
  /** De 0 a 1. */
  progress: number;
  error: string | null;
  updatedAt: string;
}

export interface JobsApi {
  list(): Promise<JobSummary[]>;
  retry(id: string): Promise<void>;
}
