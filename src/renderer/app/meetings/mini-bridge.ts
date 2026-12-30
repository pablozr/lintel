import { inject, Injectable } from '@angular/core';
import type { MiniCommand } from '../../../shared/contracts';
import { LINTEL_API } from '../core/api';
import { Workspace } from '../core/workspace';
import { Recorder } from './recorder';

/** O lado da janela principal da mini janela: publica o estado da gravação e executa os comandos dela. */
@Injectable({ providedIn: 'root' })
export class MiniBridge {
  private readonly api = inject(LINTEL_API);
  private readonly rec = inject(Recorder);
  private readonly ws = inject(Workspace);
  private open = false;

  constructor() {
    this.api.mini.onVisibility((open) => {
      this.open = open;
      this.publish();
    });
    this.api.mini.onCommand((command) => this.run(command));
    this.rec.onChange(() => this.publish());
  }

  private run(command: MiniCommand): void {
    if (command.type === 'nota') this.rec.addNote(command.text);
    else if (command.type === 'parar') void this.rec.stop();
  }

  private publish(): void {
    if (!this.open) return;
    const state = this.rec.state();
    if (state !== 'gravando' && state !== 'parando') {
      void this.api.mini.publish(null);
      return;
    }
    const { mic, sistema } = this.rec.levels();
    void this.api.mini.publish({
      elapsed: this.rec.elapsed(),
      mic,
      sistema,
      stopping: state === 'parando',
      project: this.ws.projects().find((p) => p.id === this.rec.projectId())?.name ?? '',
      notes: this.rec.notes().length,
      error: this.rec.error(),
    });
  }
}
