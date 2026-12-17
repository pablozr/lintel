import type { StageStatus, StageSummary } from '../../../shared/contracts';

export const statusLabel: Record<StageStatus, string> = {
  'nao-iniciada': 'Não iniciada',
  rodando: 'Rodando',
  'esperando-voce': 'Esperando você',
  aprovada: 'Aprovada',
};

/** A etapa atual é a primeira ainda não aprovada; com todas aprovadas, a última. */
export function currentStage(stages: StageSummary[]): StageSummary | undefined {
  return stages.find((s) => s.status !== 'aprovada') ?? stages.at(-1);
}

/** Classe do ponto da etapa no trilho e na sidebar. */
export function dotClass(stage: StageSummary, stages: StageSummary[]): string {
  if (stage.status === 'aprovada') return 'feito';
  if (stage.status === 'esperando-voce') return 'esperando';
  return currentStage(stages)?.id === stage.id ? 'atual' : '';
}

/** Tira o prefixo que o Electron põe nos erros do IPC e deixa só a mensagem. */
export function errorMessage(error: unknown): string {
  const text = error instanceof Error ? error.message : String(error);
  return text.replace(/^Error invoking remote method '[^']+': (?:\w*Error: )?/, '');
}

export function formatDate(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? iso
    : date.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
}
