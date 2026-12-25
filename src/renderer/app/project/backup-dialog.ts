import { Component, type ElementRef, effect, inject, input, output, signal, viewChild } from '@angular/core';
import type { ProjectBackupInfo, ProjectSummary } from '../../../shared/contracts';
import { LINTEL_API } from '../core/api';
import { errorMessage, formatBytes } from '../core/format';

/** Copia o projeto, com o áudio, para uma pasta escolhida (ADR-0031). */
@Component({
  selector: 'app-backup-dialog',
  template: `
    <dialog #dialog class="dialogo" data-testid="backup-dialog" aria-labelledby="copia-titulo" (cancel)="$event.preventDefault(); close()">
      <h2 class="titulo" id="copia-titulo">{{ done() ? 'Cópia pronta' : 'Fazer cópia do projeto' }}</h2>
      @if (done(); as copy) {
        <p data-testid="backup-done">
          {{ copy.files.toLocaleString('pt-BR') }} arquivos, {{ formatBytes(copy.bytes) }}, relidos e iguais aos originais.
        </p>
        <p class="mono caminho">{{ copy.dir }}</p>
        @if (copy.skipped.length) {
          <p class="atencao">Links ficaram de fora: {{ copy.skipped.join(', ') }}.</p>
        }
        <p>Para trazer de volta: Configurações › Projetos › Restaurar cópia.</p>
      } @else {
        <p>Leva a pasta inteira: áudio das reuniões, documentos, versões e aprovações. Escolha uma pasta em outro disco.</p>
        <p>Ficam de fora as conversas com o agente e as vozes salvas, que têm cópia própria em Configurações › Falantes.</p>
        <p class="atencao">A cópia não é cifrada: quem abrir a pasta ouve as reuniões.</p>
      }
      @if (error(); as message) {
        <p class="erro" role="alert">{{ message }}</p>
      }
      <div class="acoes">
        @if (done()) {
          <button class="btn btn-primary" data-testid="backup-close" (click)="close()">Fechar</button>
        } @else {
          <button class="btn" [disabled]="copying()" (click)="close()">Cancelar</button>
          <button class="btn btn-primary" data-testid="backup-start" [disabled]="copying()" (click)="start()">
            {{ copying() ? 'Copiando e conferindo…' : 'Escolher pasta' }}
          </button>
        }
      </div>
    </dialog>
  `,
  styles: `
    .dialogo {
      width: 480px;
      max-width: calc(100vw - 64px);
      padding: var(--space-6);
      border: 1px solid var(--border);
      border-radius: var(--radius-xl);
      background: var(--raised);
      color: var(--text);
      box-shadow: var(--shadow-float);
    }
    /* O foco cai no diálogo ao abrir e quando o botão some; o contorno é para os controles. */
    .dialogo:focus-visible {
      outline: 0;
    }
    .dialogo::backdrop {
      background: var(--scrim);
    }
    .titulo {
      margin: 0 0 var(--space-3);
      font-size: 17px;
      line-height: 24px;
      font-weight: 600;
      letter-spacing: -0.01em;
    }
    p:not(.erro) {
      margin: 0 0 var(--space-2);
      color: var(--text-muted);
    }
    .caminho {
      color: var(--text);
      overflow-wrap: anywhere;
      user-select: all;
    }
    .atencao {
      color: var(--warning);
    }
    .acoes {
      display: flex;
      justify-content: flex-end;
      gap: var(--space-2);
      margin-top: var(--space-6);
    }
  `,
})
export class BackupDialog {
  readonly project = input.required<ProjectSummary>();
  readonly closed = output();

  private readonly api = inject(LINTEL_API);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  protected readonly copying = signal(false);
  protected readonly done = signal<ProjectBackupInfo | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly formatBytes = formatBytes;

  constructor() {
    effect(() => {
      const dialog = this.dialog().nativeElement;
      if (!dialog.open) dialog.showModal();
    });
  }

  protected close(): void {
    if (!this.copying()) this.closed.emit();
  }

  protected async start(): Promise<void> {
    this.error.set(null);
    this.copying.set(true);
    try {
      const dir = await this.api.settings.chooseFolder();
      if (dir) this.done.set(await this.api.projects.backUp(this.project().id, dir));
    } catch (error) {
      this.error.set(errorMessage(error));
    } finally {
      this.copying.set(false);
    }
  }
}
