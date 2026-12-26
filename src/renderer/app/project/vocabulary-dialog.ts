import { Component, computed, type ElementRef, effect, inject, input, output, signal, viewChild } from '@angular/core';
import type { ProjectSummary } from '../../../shared/contracts';
import { LINTEL_API } from '../core/api';
import { errorMessage } from '../core/format';

const termsOf = (text: string) => text.split('\n').map((term) => term.trim()).filter(Boolean);

/** Os nomes, siglas e sistemas que a transcrição do projeto deve preferir (ADR-0035). */
@Component({
  selector: 'app-vocabulary-dialog',
  template: `
    <dialog #dialog class="dialogo" data-testid="vocabulary-dialog" aria-labelledby="vocabulario-titulo" (cancel)="$event.preventDefault(); closed.emit()">
      <h2 class="titulo" id="vocabulario-titulo">Vocabulário da transcrição</h2>
      <p>Escreva os nomes, siglas e sistemas que a transcrição costuma errar. Ela passa a preferir estes termos quando o som é parecido.</p>
      <label class="campo">
        <span>Termos, um por linha</span>
        <textarea
          class="input termos"
          data-testid="vocabulary-terms"
          rows="8"
          placeholder="Protheus"
          spellcheck="false"
          [disabled]="busy()"
          [value]="terms()"
          (input)="terms.set($any($event.target).value)"
        ></textarea>
        <span class="caption">Vale para as próximas transcrições, que ficam mais lentas. Para uma reunião antiga, transcreva de novo.</span>
      </label>
      @if (missing().length; as count) {
        <button class="btn glossario" data-testid="vocabulary-glossary" [disabled]="busy()" (click)="addGlossary()">
          Trazer {{ count === 1 ? '1 termo' : count + ' termos' }} do glossário
        </button>
      }
      @if (error(); as message) {
        <p class="erro" role="alert">{{ message }}</p>
      }
      <div class="acoes">
        <button class="btn" (click)="closed.emit()">Cancelar</button>
        <button class="btn btn-primary" data-testid="vocabulary-save" [disabled]="busy()" (click)="save()">Salvar</button>
      </div>
    </dialog>
  `,
  styleUrl: './project-dialog.css',
  styles: `
    .campo {
      display: grid;
      gap: var(--space-2);
      margin-top: var(--space-4);
    }
    .termos {
      height: auto;
      padding: var(--space-2) var(--space-3);
      line-height: 20px;
      resize: vertical;
    }
    .glossario,
    .erro {
      margin-top: var(--space-3);
    }
  `,
})
export class VocabularyDialog {
  readonly project = input.required<ProjectSummary>();
  readonly closed = output();

  private readonly api = inject(LINTEL_API);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  /** Ocupado também até ler a lista: salvar antes disso apagaria os termos. */
  protected readonly busy = signal(true);
  protected readonly terms = signal('');
  protected readonly error = signal<string | null>(null);
  private readonly glossary = signal<string[]>([]);
  /** Os termos do glossário que ainda não estão na lista. */
  protected readonly missing = computed(() => {
    const listed = new Set(termsOf(this.terms()).map((term) => term.toLowerCase()));
    return this.glossary().filter((term) => !listed.has(term.toLowerCase()));
  });

  constructor() {
    effect(() => {
      const dialog = this.dialog().nativeElement;
      if (dialog.open) return;
      dialog.showModal();
      void this.load();
    });
  }

  protected addGlossary(): void {
    this.terms.set([...termsOf(this.terms()), ...this.missing()].join('\n'));
  }

  protected async save(): Promise<void> {
    this.error.set(null);
    this.busy.set(true);
    try {
      await this.api.projects.setVocabulary(this.project().id, termsOf(this.terms()));
      this.closed.emit();
    } catch (error) {
      this.error.set(errorMessage(error));
      this.busy.set(false);
    }
  }

  private async load(): Promise<void> {
    try {
      const id = this.project().id;
      const [terms, glossary] = await Promise.all([this.api.projects.vocabulary(id), this.api.artifacts.glossaryTerms(id)]);
      this.terms.set(terms.join('\n'));
      this.glossary.set(glossary);
      this.busy.set(false);
    } catch (error) {
      this.error.set(errorMessage(error));
    }
  }
}
