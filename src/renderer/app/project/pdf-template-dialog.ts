import { Component, type ElementRef, computed, effect, inject, input, output, signal, viewChild } from '@angular/core';
import type { PdfTemplate, ProjectSummary } from '../../../shared/contracts';
import { LINTEL_API } from '../core/api';
import { Confirm } from '../core/confirm';
import { errorMessage } from '../core/format';
import { icons } from '../core/icons';
import { sectionRows, sectionsToSave, type SectionRow } from './pdf-template-sections';

/** O formato da empresa no PDF de requisitos (ADR-0041). */
@Component({
  selector: 'app-pdf-template-dialog',
  template: `
    <dialog #dialog class="dialogo largo" data-testid="template-dialog" aria-labelledby="modelo-titulo" (cancel)="$event.preventDefault(); closed.emit()">
      <h2 class="titulo" id="modelo-titulo">Modelo do PDF</h2>
      <p>Deixa o PDF de requisitos com a cara da empresa. O texto dos requisitos não muda.</p>
      <div class="linha">
        <label class="campo empresa">
          <span>Empresa</span>
          <input class="input" data-testid="template-company" maxlength="80" [disabled]="off()" [value]="company()" (input)="company.set($any($event.target).value)" />
        </label>
        <label class="campo">
          <span>Cor</span>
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
            <button class="btn btn-ghost icone" title="Subir" [attr.aria-label]="'Subir ' + section.title" [disabled]="first" (click)="move(i, -1)">
              <svg viewBox="0 0 24 24"><path [attr.d]="icons.arrowUp" /></svg>
            </button>
            <button class="btn btn-ghost icone" title="Descer" [attr.aria-label]="'Descer ' + section.title" [disabled]="last" (click)="move(i, 1)">
              <svg viewBox="0 0 24 24"><path [attr.d]="icons.arrowDown" /></svg>
            </button>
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
  styles: `
    .linha { display: flex; gap: var(--space-4); }
    .empresa { flex: 1; }
    .cor, .logo, .secao, .marca { display: flex; align-items: center; gap: var(--space-2); }
    .cor .input { width: 110px; }
    .cor [type='color'] { width: 32px; height: 32px; padding: 3px; border: 1px solid var(--border-strong); border-radius: var(--radius-md); background: var(--raised); }
    .cor ::-webkit-color-swatch-wrapper { padding: 0; }
    .cor ::-webkit-color-swatch { border: 0; border-radius: var(--radius-sm); }
    .logo img { max-width: 160px; max-height: 40px; }
    .marca { margin-top: var(--space-4); font: var(--font-ui); }
    fieldset { margin: var(--space-4) 0 0; padding: 0; border: 0; }
    legend { padding: 0; font: var(--font-ui); }
    .secao { margin: var(--space-2) 0; }
    .secao .input { flex: 1; min-width: 0; }
    .secao .marca { margin: 0; }
    .voltar { margin-right: auto; }
  `,
})
export class PdfTemplateDialog {
  readonly project = input.required<ProjectSummary>();
  readonly closed = output();

  protected readonly icons = icons;
  private readonly api = inject(LINTEL_API);
  private readonly confirm = inject(Confirm);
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
  protected readonly sections = signal<SectionRow[]>([]);
  private documentSections: string[] = [];
  /** O projeto do modelo na tela: outro pode abrir por trás antes de salvar. */
  private loaded: ProjectSummary | null = null;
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

  protected change(index: number, patch: Partial<SectionRow>): void {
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
    const { id } = this.loaded ?? this.project();
    const template: PdfTemplate = {
      company: this.company().trim(),
      color: this.color().trim(),
      footer: this.footer().trim(),
      cover: this.cover(),
      logo: this.logo(),
      sections: sectionsToSave(this.sections(), this.documentSections),
    };
    await this.run(() => this.api.artifacts.savePdfTemplate(id, template, this.newLogo()));
  }

  protected async reset(): Promise<void> {
    // Outro projeto pode abrir antes da resposta: vale o da pergunta.
    const { id, name } = this.loaded ?? this.project();
    if (!(await this.confirm.ask({ title: `Voltar "${name}" ao padrão?`, text: 'Apaga o modelo do PDF deste projeto. O que havia fica no histórico do git.', action: 'Voltar ao padrão', danger: true }))) return;
    await this.run(() => this.api.artifacts.resetPdfTemplate(id));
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
    const project = this.project();
    try {
      const view = await this.api.artifacts.pdfTemplate(project.id);
      this.loaded = project;
      const { template } = view;
      this.company.set(template.company);
      this.color.set(template.color);
      this.footer.set(template.footer);
      this.cover.set(template.cover);
      this.logo.set(template.logo);
      this.preview.set(view.logo);
      this.documentSections = view.documentSections;
      this.sections.set(sectionRows(template.sections, view.documentSections));
      this.saved.set(view.saved);
      this.locked.set(view.locked);
      this.error.set(view.problem);
      this.busy.set(false);
    } catch (error) {
      this.error.set(errorMessage(error));
    }
  }
}
