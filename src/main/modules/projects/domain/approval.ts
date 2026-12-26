import { STAGES, type StageId, type StageStatus, type StageVersion } from '../../../../shared/contracts';

/** Uma tag `<etapa>-aprovado-vN` (ADR-0011), já lida do git. */
export interface ApprovalTag {
  stage: StageId;
  version: number;
  /** Commit marcado: o último que mexeu na pasta da etapa quando ela foi aprovada. */
  commit: string;
  by: string;
  date: string;
}

/** O que mudou no git depois da aprovação mais recente de uma etapa. */
export interface ApprovalDrift {
  /** A pasta da própria etapa mudou: a versão atual não é a aprovada. */
  ownChanged: boolean;
  /** Uma etapa anterior mudou: a versão aprovada partiu de algo que não vale mais. */
  earlierChanged: boolean;
}

export const MAX_APPROVER_LENGTH = 80;

export class InvalidApprover extends Error {}

const TAG = /^([a-z]+)-aprovado-v(\d+)$/;
const MESSAGE = /^Aprovado por (.+)$/;

export function approvalTagName(stage: StageId, version: number): string {
  return `${stage}-aprovado-v${version}`;
}

export function parseApprovalTag(name: string): { stage: StageId; version: number } | null {
  const match = TAG.exec(name);
  const stage = STAGES.find((s) => s.id === match?.[1]);
  return match && stage ? { stage: stage.id, version: Number(match[2]) } : null;
}

export function approvalMessage(by: string): string {
  return `Aprovado por ${by}`;
}

/** Quem aprovou, da mensagem da tag. Uma tag feita fora do app fica com a mensagem inteira. */
export function approverOf(message: string): string {
  const text = message.trim();
  return MESSAGE.exec(text)?.[1] ?? text;
}

export function normalizeApprover(by: string): string {
  const trimmed = by.trim().replace(/\s+/g, ' ');
  if (!trimmed) throw new InvalidApprover('Diga quem aprovou.');
  if (trimmed.length > MAX_APPROVER_LENGTH)
    throw new InvalidApprover(`O nome de quem aprovou pode ter até ${MAX_APPROVER_LENGTH} caracteres.`);
  return trimmed;
}

/** A aprovação de maior N de cada etapa. */
export function latestApprovals(tags: readonly ApprovalTag[]): Map<StageId, ApprovalTag> {
  const latest = new Map<StageId, ApprovalTag>();
  for (const tag of tags) {
    const current = latest.get(tag.stage);
    if (!current || tag.version > current.version) latest.set(tag.stage, tag);
  }
  return latest;
}

export function nextApprovalVersion(tags: readonly ApprovalTag[], stage: StageId): number {
  return (latestApprovals(tags).get(stage)?.version ?? 0) + 1;
}

/** Os caminhos das etapas antes desta, na ordem do fluxo. */
export function earlierPaths(stage: StageId): string[] {
  const index = STAGES.findIndex((s) => s.id === stage);
  return STAGES.slice(0, Math.max(0, index)).flatMap((s) => [s.folder, ...s.extras]);
}

/**
 * O estado da etapa a partir da aprovação mais recente. Sem aprovação, ou com a etapa mudada
 * depois dela, vale o estado guardado, menos os dois que só a aprovação dá.
 */
export function stageStatus(stored: StageStatus, drift: ApprovalDrift | null): StageStatus {
  if (drift && !drift.ownChanged) return drift.earlierChanged ? 'desatualizada' : 'aprovada';
  if (drift) return 'esperando-voce';
  return stored === 'aprovada' || stored === 'desatualizada' ? 'nao-iniciada' : stored;
}

/** Põe nas versões da etapa as aprovações que caem nelas. */
export function withApprovals(versions: StageVersion[], tags: readonly ApprovalTag[], stage: StageId): StageVersion[] {
  const latestByCommit = new Map<string, ApprovalTag>();
  for (const tag of tags) {
    if (tag.stage !== stage) continue;
    const current = latestByCommit.get(tag.commit);
    if (!current || tag.version > current.version) latestByCommit.set(tag.commit, tag);
  }
  return versions.map((version) => {
    const tag = latestByCommit.get(version.hash);
    return tag ? { ...version, approval: { version: tag.version, by: tag.by, date: tag.date } } : version;
  });
}
