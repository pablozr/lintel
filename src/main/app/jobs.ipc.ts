import { jobsChannels } from '../../shared/contracts';
import { expectString, type IpcRegistry } from '../platform/ipc';
import type { JobQueue } from '../platform/jobs';

export function registerJobsIpc(ipc: IpcRegistry, jobs: Pick<JobQueue, 'list' | 'retry'>): void {
  ipc.handle(jobsChannels.list, () => jobs.list());
  ipc.handle(jobsChannels.retry, (_e, id) => jobs.retry(expectString(id, 'id')));
}
