import { Component, input } from '@angular/core';
import type { StageSummary } from '../../../shared/contracts';
import { stageMark, stageNote } from '../core/format';
import { StageMarkIcon } from './stage-mark';

/** As cinco etapas de um projeto em linha, nas mesmas colunas dos nomes que o início põe em cima. */
@Component({
  selector: 'app-stage-track',
  imports: [StageMarkIcon],
  host: { 'aria-hidden': 'true' },
  template: `
    @for (stage of stages(); track stage.id) {
      @let mark = stageMark(stage, stages());
      <span [class.feito]="mark === 'feito'" [title]="title(stage)">
        <app-stage-mark [mark]="mark" />
      </span>
    }
  `,
  styles: `
    :host {
      display: grid;
      grid-template-columns: repeat(5, minmax(0, 1fr));
    }
    span {
      position: relative;
      display: grid;
      place-items: center;
      height: 32px;
    }
    /* O fio até a próxima etapa: mais forte no trecho já percorrido. */
    span:not(:last-child)::after {
      content: '';
      position: absolute;
      top: 50%;
      left: calc(50% + 12px);
      width: calc(100% - 24px);
      height: 1px;
      background: var(--border);
    }
    .feito:not(:last-child)::after {
      background: var(--border-strong);
    }
  `,
})
export class StageTrack {
  readonly stages = input.required<StageSummary[]>();
  protected readonly stageMark = stageMark;

  protected title(stage: StageSummary): string {
    const note = stageNote(stage, this.stages());
    return note ? `${stage.label}: ${note.toLowerCase()}` : stage.label;
  }
}
