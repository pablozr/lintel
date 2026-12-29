import { Component, type ElementRef, computed, effect, inject, input, output, signal, viewChild } from '@angular/core';
import type { PdfTemplate, ProjectSummary } from '../../../shared/contracts';
import { LINTEL_API } from '../core/api';
import { errorMessage } from '../core/format';

interface Row {
  title: string;
  name: string;
  hidden: boolean;
}

/** As citadas no modelo primeiro, na ordem dele; depois as demais do documento, como aparecem. */
function rows(sections: PdfTemplate['sections'], document: string[]): Row[] {
  const cited = sections.map((s) => s.title);
  return [...sections.map((s) => ({ ...s })), ...document.filter((title) => !cited.includes(title)).map((title) => ({ title, name: '', hidden: false }))];
}

/** O formato da empresa no PDF de requisitos (ADR-0041). */
@Component({
  selector: 'app-pdf-template-dialog',
  template: `
    <dialog #dialog class="dialogo" data-testid="template-dialog" aria-labelledby="modelo-titulo" (cancel)="$event.preventDefault(); closed.emit()">
      <h2 class="titulo" id="modelo-titulo">Modelo do PDF</h2>
      <p>Deixa o PDF de requisitos com a cara da empresa. O texto dos requisitos não muda.</p>
      <div class="linha">
        <label class="campo empresa">
          <span>Empresa</span>
          <input class="input" data-testid="template-company" maxlength="80" [disabled]="off()" [value]="company()" (input)="company.set($any($event.target).value)" />
        </label>
        <label class="campo">
          <span>Cor (#rrggbb)</span>
          <span class="cor">
            <input class="input" data-testid="template-color" maxlength="7" placeholder="#1a5fb4" spellcheck="false" [disabled]="off()" [value]="color()" (input)="color.set($any($event.target).value)" />
            <input type="color" aria-label="Escolher a cor" [disabled]="off()" [value]="color() || '#1a1a1a'" (input)="color.set($any($event.target).value)" />
          </span>
        </label>
      </div>
      <div class="campo">
        <span>Logotipo (PNG ou JPEG, até 1 MB)</span>
        <span class="logo">
          @if (preview(); as src) {
            <img data-testid="template-logo-preview" [src]="src" alt="Logotipo atual" />
          } @else {
            <span class="caption">{{ logo() ?? 'Sem logotipo' }}</span>
          }
          <button class="btn" data-testid="template-logo" [disabled]="off()" (click)="chooseLogo()">Escolher arquivo…</button>
          @if (logo() || newLogo()) {
            <button class="btn btn-ghost" data-testid="template-logo-remove" [disabled]="off()" (click)="removeLogo()">Remover</button>
          }
        </span>
      </div>
      <label class="campo">
        <span>Texto extra no rodapé</span>
        <input class="input" data-testid="template-footer" maxlength="120" [disabled]="off()" [value]="footer()" (input)="footer.set($any($event.target).value)" />
      </label>
      <label class="marca">
        <input type="checkbox" data-testid="template-cover" [disabled]="off()" [checked]="cover()" (change)="cover.set($any($event.target).checked)" />
        Com capa
      </label>
      <fieldset [disabled]="off()">
        <legend>Seções do documento</legend>
        @for (section of sections(); track section.title; let i = $index, first = $first, last = $last) {
          <div class="secao" data-testid="template-section">
            <button class="btn btn-ghost" [attr.aria-label]="'Subir ' + section.title" [disabled]="first" (click)="move(i, -1)">↑</button>
            <button class="btn btn-ghost" [attr.aria-label]="'Descer ' + section.title" [disabled]="last" (click)="move(i, 1)">↓</button>
            <input class="input" maxlength="120" [attr.aria-label]="'Nome no PDF para ' + section.title" [title]="section.title" [placeholder]="section.title" [value]="section.name" (input)="change(i, { name: $any($event.target).value })" />
            <label class="marca">
              <input type="checkbox" [attr.aria-label]="'Ocultar ' + section.title" [checked]="section.hidden" (change)="change(i, { hidden: $any($event.target).checked })" />
              Ocultar
            </label>
          </div>
        } @empty {
          <p>Aparecem quando houver o documento de requisitos.</p>
        }
        <span class="caption">O PDF avisa quais seções ficaram de fora. O PDF de mudança sempre mostra tudo.</span>
      </fieldset>
      @if (error(); as message) {
        <p class="erro" role="alert">{{ message }}</p>
      }
      <div class="acoes">
        @if (saved()) {
          <button class="btn btn-ghost voltar" data-testid="template-reset" [disabled]="busy()" (click)="reset()">Voltar ao padrão</button>
        }
        <button class="btn" (click)="closed.emit()">Cancelar</button>
        <button class="btn btn-primary" data-testid="template-save" [disabled]="busy() || locked()" (click)="save()">Salvar</button>
      </div>
    </dialog>
  `,
  styleUrl: './project-dialog.css',
  styles: `
    .dialogo { width: 560px; }
    .linha { display: flex; gap: var(--space-4); }
    .empresa { flex: 1; }
    .campo { display: grid; gap: var(--space-2); margin-top: var(--space-4); }
    .cor, .logo, .secao, .marca { display: flex; align-items: center; gap: var(--space-2); }
    .cor .input { width: 110px; }
    .logo img { max-width: 160px; max-height: 40px; }
    .marca { margin-top: var(--space-3); }
    fieldset { margin: var(--space-4) 0 0; padding: 0; border: 0; }
    legend { padding: 0; }
    .secao { margin: var(--space-2) 0; }
    .secao .input { flex: 1; min-width: 0; }
    .secao .marca { margin: 0; }
    .erro { margin-top: var(--space-3); }
    .voltar { margin-right: auto; }
  `,
})
export class PdfTemplateDialog {
  readonly project = input.required<ProjectSummary>();
  readonly closed = output();

  private readonly api = inject(LINTEL_API);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  /** Ocupado também até ler o modelo: salvar antes disso apagaria o que há nele. */
  protected readonly busy = signal(true);
  protected readonly locked = signal(false);
  protected readonly off = computed(() => this.busy() || this.locked());
  protected readonly saved = signal(false);
  protected readonly company = signal('');
  protected readonly color = signal('');
  protected readonly footer = signal('');
  protected readonly cover = signal(true);
  protected readonly logo = signal<string | null>(null);
  protected readonly newLogo = signal<string | null>(null);
  protected readonly preview = signal<string | null>(null);
  protected readonly sections = signal<Row[]>([]);
  protected readonly error = signal<string | null>(null);

  constructor() {
    effect(() => {
      const dialog = this.dialog().nativeElement;
      if (dialog.open) return;
      dialog.showModal();
      void this.load();
    });
  }

  protected move(index: number, step: -1 | 1): void {
    const list = [...this.sections()];
    const [row] = list.splice(index, 1);
    list.splice(index + step, 0, row!);
    this.sections.set(list);
  }

  protected change(index: number, patch: Partial<Row>): void {
    this.sections.update((list) => list.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  }

  protected async chooseLogo(): Promise<void> {
    this.error.set(null);
    try {
      const image = await this.api.artifacts.chooseLogo();
      if (!image) return;
      this.newLogo.set(image);
      this.preview.set(image);
    } catch (error) {
      this.error.set(errorMessage(error));
    }
  }

  protected removeLogo(): void {
    this.logo.set(null);
    this.newLogo.set(null);
    this.preview.set(null);
  }

  protected async save(): Promise<void> {
    const template: PdfTemplate = {
      company: this.company().trim(),
      color: this.color().trim(),
      footer: this.footer().trim(),
      cover: this.cover(),
      logo: this.logo(),
      sections: this.sections().map((row) => ({ ...row, name: row.name.trim() })),
    };
    await this.run(() => this.api.artifacts.savePdfTemplate(this.project().id, template, this.newLogo()));
  }

  protected async reset(): Promise<void> {
    if (!window.confirm('Voltar ao padrão apaga o modelo deste projeto. O que havia fica no histórico do git.')) return;
    await this.run(() => this.api.artifacts.resetPdfTemplate(this.project().id));
  }

  private async run(action: () => Promise<void>): Promise<void> {
    this.error.set(null);
    this.busy.set(true);
    try {
      await action();
      this.closed.emit();
    } catch (error) {
      this.error.set(errorMessage(error));
      this.busy.set(false);
    }
  }

  private async load(): Promise<void> {
    try {
      const view = await this.api.artifacts.pdfTemplate(this.project().id);
      const { template } = view;
      this.company.set(template.company);
      this.color.set(template.color);
      this.footer.set(template.footer);
      this.cover.set(template.cover);
      this.logo.set(template.logo);
      this.preview.set(view.logo);
      this.sections.set(rows(template.sections, view.documentSections));
      this.saved.set(view.saved);
      this.locked.set(view.locked);
      this.error.set(view.problem);
      this.busy.set(false);
    } catch (error) {
      this.error.set(errorMessage(error));
    }
  }
}
