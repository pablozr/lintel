import { Component, type ElementRef, effect, inject, input, output, signal, viewChild } from '@angular/core';
import type { CodeLinkView, ProjectSummary, ProviderId } from '../../../shared/contracts';
import { LINTEL_API } from '../core/api';
import { errorMessage } from '../core/format';
import { icons } from '../core/icons';

/** O repositório ligado ao projeto: o que iria ao agente, o que fica de fora e o aceite por provedor (ADR-0049). */
@Component({
  selector: 'app-code-dialog',
  template: `
    <dialog #dialog class="dialogo" data-testid="code-dialog" aria-labelledby="codigo-titulo" (cancel)="$event.preventDefault(); closed.emit()">
      <h2 class="titulo" id="codigo-titulo">Repositório ligado</h2>
      @if (view(); as v) {
        @if (!v.path) {
          <p>Ligue a pasta de um repositório git para o arquiteto partir do sistema que já existe.</p>
          <p>O Lintel só lê: ele monta uma cópia temporária e filtrada, e não roda nada do repositório.</p>
        } @else {
          <p class="caminho" data-testid="code-path">{{ v.path }}</p>
          @if (v.problem) {
            <p class="erro" role="alert">{{ v.problem }}</p>
          } @else {
            <p data-testid="code-files">{{ v.files.length === 1 ? '1 arquivo iria ao agente.' : v.files.length + ' arquivos iriam ao agente.' }}</p>
            <div class="arquivos" data-testid="code-included">
              <details open>
                <summary>
                  <svg class="icon" viewBox="0 0 24 24"><path [attr.d]="icons.file" /></svg>
                  Vão ao agente ({{ v.files.length }})
                </summary>
                <ul>
                  @for (path of v.files; track path) {
                    <li>{{ path }}</li>
                  }
                </ul>
              </details>
            </div>
            <div class="arquivos" data-testid="code-excluded">
              @for (group of v.excluded; track group.reason) {
                <details [open]="group.security">
                  <summary>
                    <svg class="icon" viewBox="0 0 24 24" [class.seguranca]="group.security"><path [attr.d]="group.security ? icons.alert : icons.file" /></svg>
                    {{ group.security ? 'Fora por segurança' : 'Fora' }}: {{ group.label }} ({{ group.paths.length }})
                  </summary>
                  <ul>
                    @for (path of group.paths; track path) {
                      <li>{{ path }}</li>
                    }
                  </ul>
                </details>
              }
            </div>
          }
          <h3>Aviso antes de enviar</h3>
          <p>
            Trechos do código deste repositório vão para o provedor escolhido, que os trata nos termos da sua conta. O filtro tira os segredos que
            reconhece, mas não garante que não sobre nenhum. O aceite vale para este repositório e este provedor.
          </p>
          <p data-testid="code-warning">
            O resumo aprovado em atual/ pode ir a qualquer provedor nas etapas seguintes, inclusive o Codex, que consegue ler outras pastas do seu
            disco, como este repositório.
          </p>
          <ul class="provedores">
            @for (provider of v.providers; track provider.id) {
              <li [attr.data-testid]="'code-provider-' + provider.id">
                <span class="nome">{{ provider.label }}</span>
                @if (provider.blocked) {
                  <span class="motivo"><svg class="icon" viewBox="0 0 24 24"><path [attr.d]="icons.x" /></svg> {{ provider.blocked }}</span>
                } @else if (provider.accepted) {
                  <span class="motivo"><svg class="icon" viewBox="0 0 24 24"><path [attr.d]="icons.check" /></svg> Aviso aceito</span>
                } @else {
                  <button class="btn" [attr.data-testid]="'code-accept-' + provider.id" [disabled]="busy() || !!v.problem" (click)="accept(provider.id)">
                    Aceitar o envio ao {{ provider.label }}
                  </button>
                }
              </li>
            }
          </ul>
        }
      }
      @if (error(); as message) {
        <p class="erro" role="alert">{{ message }}</p>
      }
      <div class="acoes">
        @if (view()?.path) {
          <button class="btn btn-ghost" data-testid="code-unlink" [disabled]="busy()" (click)="unlink()">Desligar</button>
          <button class="btn" data-testid="code-link" [disabled]="busy()" (click)="link()">Trocar pasta…</button>
          <button class="btn btn-primary" data-testid="code-close" (click)="closed.emit()">Concluir</button>
        } @else {
          <button class="btn" data-testid="code-close" (click)="closed.emit()">Cancelar</button>
          <button class="btn btn-primary" data-testid="code-link" [disabled]="busy()" (click)="link()">Escolher pasta…</button>
        }
      </div>
    </dialog>
  `,
  styleUrl: './project-dialog.css',
  styles: `
    .dialogo {
      width: 560px;
    }
    h3 {
      margin: var(--space-4) 0 var(--space-2);
      font: 600 13px/20px var(--font-sans);
    }
    .caminho {
      overflow-wrap: anywhere;
      font-family: var(--font-mono);
      font-size: 12px;
    }
    .arquivos {
      max-height: 140px;
      overflow-y: auto;
      font: var(--font-caption);
    }
    .arquivos summary {
      display: flex;
      align-items: center;
      gap: var(--space-2);
      min-height: 28px;
      cursor: pointer;
    }
    .arquivos ul {
      margin: 0 0 var(--space-2);
      padding-left: var(--space-6);
      color: var(--text-muted);
      overflow-wrap: anywhere;
    }
    .seguranca {
      color: var(--warning);
    }
    .provedores {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .provedores li {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-3);
      min-height: 40px;
      border-top: 1px solid var(--hair);
    }
    .nome {
      flex: none;
    }
    .motivo {
      display: flex;
      align-items: flex-start;
      gap: var(--space-2);
      font: var(--font-caption);
      color: var(--text-muted);
    }
  `,
})
export class CodeDialog {
  readonly project = input.required<ProjectSummary>();
  readonly closed = output();

  private readonly api = inject(LINTEL_API);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  protected readonly icons = icons;
  protected readonly view = signal<CodeLinkView | null>(null);
  protected readonly busy = signal(true);
  protected readonly error = signal<string | null>(null);

  constructor() {
    effect(() => {
      const dialog = this.dialog().nativeElement;
      if (dialog.open) return;
      dialog.showModal();
      void this.run((id) => this.api.code.get(id));
    });
  }

  protected link(): void {
    void this.run((id) => this.api.code.link(id));
  }

  protected unlink(): void {
    void this.run((id) => this.api.code.unlink(id));
  }

  protected accept(provider: ProviderId): void {
    void this.run((id) => this.api.code.acceptConsent(id, provider));
  }

  private async run(action: (projectId: string) => Promise<CodeLinkView>): Promise<void> {
    this.error.set(null);
    this.busy.set(true);
    try {
      this.view.set(await action(this.project().id));
    } catch (error) {
      this.error.set(errorMessage(error));
    }
    this.busy.set(false);
  }
}
