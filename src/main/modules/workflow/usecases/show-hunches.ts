import type { HunchesBeside } from '../../../../shared/contracts';
import { decisionsVersion } from '../../../../shared/decisions-version';
import { hunchesOf } from '../domain/hunch-links';
import type { WorkflowDeps } from '../ports';
import { linkingHunches } from './link-hunches';

/** O palpite de cada decisão da arquitetura que está na pasta, só para a tela de quem respondeu. */
export async function showHunches({ hunches, projectDir, workspace }: Pick<WorkflowDeps, 'hunches' | 'projectDir' | 'workspace'>, projectId: string): Promise<HunchesBeside | null> {
  await linkingHunches(projectId);
  if (!hunches.enabled()) return null;
  const yaml = await workspace.readText(projectDir(projectId), 'arquitetura/decisoes.yaml');
  const asked = hunches.store.asked(projectId);
  if (yaml === null || !asked) return null;
  const version = decisionsVersion(hunches.readDecisions(yaml));
  return { version, hunches: hunchesOf(hunches.store.links(asked.runId, version), asked.questions) };
}
