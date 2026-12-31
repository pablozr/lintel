import { Component, effect, ElementRef, input, model, output, viewChild } from '@angular/core';
import type { StageApproval, StageId, StageStatus, StageSummary } from '../../../shared/contracts';
import { formatDate, pendingWork } from '../core/format';
import { icons } from '../core/icons';
import { DeliverMenu } from './deliver-menu';

const NAMES: Record<StageId, string> = {
  reunioes: 'a Reunião',
  ata: 'a Ata',
  requisitos: 'os Requisitos',
  arquitetura: 'a Arquitetura',
  roadmap: 'o Roadmap',
};

/** A etapa que vem depois de cada uma, com o artigo: o nome dela na frase e o que o agente gera. */
const NEXT: Record<StageId, { name: string; artifact: string } | null> = {
  reunioes: { name: NAMES.ata, artifact: 'a ata' },
  ata: { name: NAMES.requisitos, artifact: 'os requisitos' },
  requisitos: { name: NAMES.arquitetura, artifact: 'a arquitetura' },
  arquitetura: { name: NAMES.roadmap, artifact: 'o roadmap' },
  roadmap: null,
};

export type BarState = {
  stage: StageId;
  status: StageStatus | undefined;
  /** O documento é anterior à última mudança de uma etapa antes dele: aprovar não começa a seguinte. */
  behind: boolean;
  /** A etapa seguinte; o Roadmap não tem. */
  next: StageSummary | undefined;
  hasDocument: boolean;
  /** A aprovação da versão atual, quando ela vale ou ficou desatualizada. */
  approval: StageApproval | null;
  verification: 'checking' | 'slow' | 'failed' | null;
  recording: boolean;
  comments: number;
  busy: boolean;
};

export type BarView = {
  tone: 'revisar' | 'feita' | 'velha' | 'conferindo';
  strong: string;
  rest: string;
  approve: { disabled: boolean; primary: boolean } | null;
  /** A pergunta do campo diz a etapa: a consultada pode não ser a aberta no trilho. */
  ask: string;
  retry: boolean;
};

/** O que a barra diz e oferece; `null` quando não há o que aprovar. */
export function barView(state: BarState): BarView | null {
  // Durante a gravação, a tela da Reunião é de quem grava.
  if (!state.hasDocument || (state.recording && state.stage === 'reunioes')) return null;
  const view = (
    tone: BarView['tone'],
    strong: string,
    rest = '',
    approve: BarView['approve'] = null,
    retry = false,
  ): BarView => ({ tone, strong, rest, approve, ask: `Quem aprovou ${NAMES[state.stage]}?`, retry });

  if (state.verification) {
    const strong = {
      checking: 'Conferindo aprovações…',
      slow: 'A conferência está demorando.',
      failed: 'Não foi possível conferir as aprovações.',
    }[state.verification];
    return view('conferindo', strong, '', { disabled: true, primary: true }, state.verification !== 'checking');
  }
  const next = NEXT[state.stage];
  const { approval } = state;
  if (approval && state.status === 'desatualizada')
    return view('velha', 'Uma etapa anterior mudou', ` depois da aprovação de ${approval.by}. Atualize o documento e aprove de novo.`);
  if (approval) {
    const after = !next ? ' O projeto está pronto para os devs.' : state.next?.status === 'nao-iniciada' ? ` Agora dá para gerar ${next.artifact}.` : '';
    return view('feita', `Aprovada por ${approval.by}, ${formatDate(approval.date)}`, `.${after}`);
  }
  const approve = { disabled: state.busy, primary: !state.comments };
  // Aprovar já dispara a etapa seguinte: a barra avisa antes do clique.
  const work = state.behind ? null : pendingWork(state.next);
  const starts = next && work ? `: o agente ${work} ${next.artifact} em seguida.` : null;
  if (state.comments) {
    const comments = state.comments === 1 ? '1 comentário' : `${state.comments} comentários`;
    return view('revisar', `Há ${comments} por enviar.`, ` Envie antes de aprovar${starts ?? '.'}`, approve);
  }
  return view('revisar', 'Leia e aprove', starts ?? (next ? ` para seguir para ${next.name}.` : ' para entregar aos devs.'), approve);
}

/** A barra fixa no alto da etapa: situação, próximo passo, versão, exportar e o portão humano. */
@Component({
  selector: 'app-stage-bar',
  imports: [DeliverMenu],
  template: `
    <header class="acao" data-testid="approval" [class.feita]="view().tone === 'feita'" [class.velha]="view().tone === 'velha'">
      @let asking = approving() && view().tone === 'revisar' && view().approve;
      <ng-content />
      <!-- Sempre montado, e só vazio com o campo aberto: o leitor de tela anuncia mudança, não elemento novo. -->
      <p class="diz" aria-live="polite">
        @if (!asking) {
          @if (view().tone === 'feita' || view().tone === 'velha') {
            <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="view().tone === 'feita' ? icons.check : icons.alert" /></svg>
          }
          <span><b>{{ view().strong }}</b><span class="resto">{{ view().rest }}</span></span>
        }
      </p>
      @if (asking) {
        <input
          class="input"
          data-testid="approver-input"
          [placeholder]="view().ask + ' Enter confirma'"
          [attr.aria-label]="view().ask"
          [disabled]="busy()"
          (keydown.enter)="approve.emit(approver.value)"
          (keydown.escape)="approving.set(false)"
          #approver
        />
        <button class="btn btn-ghost" (click)="approving.set(false)">Cancelar</button>
        <button class="btn btn-primary" [disabled]="busy()" (click)="approve.emit(approver.value)">Aprovar</button>
      } @else {
        <div class="acoes">
          @if (versions()) {
            <button class="btn btn-ghost numero" [title]="'Ver o histórico · atualizada ' + updated()" (click)="history.emit()">
              Versão {{ versions() }}
            </button>
          }
          @if (exported(); as file) {
            <span class="salvo" data-testid="pdf-saved" role="status" [title]="file">PDF salvo</span>
          }
          @if (packaged(); as file) {
            <span class="salvo" data-testid="package-saved" role="status" [title]="file">Pacote salvo</span>
          }
          @if (exportable() && !delivery()) {
            <button class="btn btn-ghost" data-testid="export-pdf" [disabled]="busy()" (click)="exportPdf.emit()">Exportar PDF</button>
          }
          @if (view().retry) {
            <button class="btn" (click)="retry.emit()">Tentar de novo</button>
          }
          @if (delivery()) {
            <app-deliver-menu
              [primary]="view().tone === 'feita'"
              [busy]="busy() || packing()"
              [pdfNote]="pdfNote()"
              (pdf)="exportPdf.emit()"
              (devPackage)="exportPackage.emit()"
              (issues)="issues.emit()"
            />
          }
          @if (view().approve; as gate) {
            <button
              class="btn aprovar"
              [class.btn-primary]="gate.primary"
              data-testid="approve"
              [disabled]="gate.disabled"
              (click)="approving.set(true)"
            >
              Aprovar
            </button>
          }
        </div>
      }
    </header>
  `,
  styles: `
    :host {
      flex: none;
      display: block;
      border-bottom: 1px solid var(--hair);
    }
    .acao {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-1) var(--space-3);
      min-height: 55px;
      padding: var(--space-2) var(--space-4) var(--space-2) var(--space-6);
    }
    .diz {
      flex: 1 1 260px;
      display: flex;
      align-items: center;
      gap: var(--space-2);
      min-width: 0;
      margin: 0;
      font: var(--font-ui);
      color: var(--text-muted);
      overflow-wrap: anywhere;
    }
    .diz:empty {
      position: absolute;
    }
    b {
      font-weight: 600;
      color: var(--text);
    }
    .icon {
      flex: none;
    }
    .feita .icon {
      color: var(--success);
    }
    .velha .icon,
    .velha b {
      color: var(--warning);
    }
    .acoes {
      display: flex;
      flex-wrap: wrap;
      justify-content: flex-end;
      align-items: center;
      gap: 6px;
      margin-left: auto;
    }
    .numero {
      font-variant-numeric: tabular-nums;
    }
    .salvo {
      font: var(--font-caption);
      color: var(--text-muted);
    }
    .aprovar {
      margin-left: 6px;
    }
    .input {
      flex: 1 1 200px;
      min-width: 0;
      margin-left: -10px;
    }
  `,
})
export class StageBar {
  readonly view = input.required<BarView>();
  /** O campo "Quem aprovou?" aberto no lugar da frase e dos botões. */
  readonly approving = model(false);
  readonly busy = input(false);
  /** O número da versão atual; 0 enquanto o documento não tem histórico. */
  readonly versions = input(0);
  readonly updated = input('');
  readonly exported = input<string | null>(null);
  readonly exportable = input(true);
  /** O Roadmap com fases: PDF, pacote e issues vão para o menu "Entregar". */
  readonly delivery = input(false);
  readonly packing = input(false);
  readonly packaged = input<string | null>(null);
  readonly pdfNote = input('');
  readonly exportPackage = output<void>();
  readonly issues = output<void>();
  readonly approve = output<string>();
  readonly exportPdf = output<void>();
  readonly retry = output<void>();
  readonly history = output<void>();

  protected readonly icons = icons;
  private readonly approver = viewChild<ElementRef<HTMLInputElement>>('approver');

  constructor() {
    effect(() => this.approver()?.nativeElement.focus());
  }
}
