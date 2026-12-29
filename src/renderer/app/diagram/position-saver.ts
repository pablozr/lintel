import type { DiagramPositions } from '../../../shared/diagram-positions';

const DEBOUNCE_MS = 300;

interface Change {
  projectId: string;
  positions: DiagramPositions;
}

/**
 * Grava as posições logo depois de soltar, e só faz o commit quando a pessoa sai do diagrama (um
 * por visita, não um por arraste). O projeto vai junto da mudança: trocar de tela não a desvia.
 */
export class PositionSaver {
  private pending: Change | null = null;
  private uncommitted: Change | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private queue: Promise<void> = Promise.resolve();

  /** `save` trata os próprios erros e diz se gravou. */
  constructor(private readonly save: (projectId: string, positions: DiagramPositions, commit: boolean) => Promise<boolean>) {}

  move(projectId: string, positions: DiagramPositions): void {
    if (this.uncommitted && this.uncommitted.projectId !== projectId) void this.leave();
    this.pending = this.uncommitted = { projectId, positions };
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.write(), DEBOUNCE_MS);
  }

  /** Grava o que ainda está esperando. */
  write(): Promise<void> {
    const change = this.pending;
    return this.send(change, false);
  }

  /** Grava e faz o commit do que mudou desde a última vez. */
  leave(): Promise<void> {
    const change = this.uncommitted;
    this.uncommitted = null;
    return this.send(change, true);
  }

  private send(change: Change | null, commit: boolean): Promise<void> {
    clearTimeout(this.timer);
    this.pending = null;
    if (change)
      this.queue = this.queue.then(async () => {
        const saved = await this.save(change.projectId, change.positions, commit).catch(() => false);
        // Recusado: a tela volta ao que está no arquivo, e sair dela não pode gravar isto depois.
        if (!saved && this.uncommitted === change) this.uncommitted = null;
      });
    return this.queue;
  }
}
