import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, input, output } from '@angular/core';
import type { StageDocument } from '../../../shared/contracts';
import type { Block } from '../../../shared/markdown';
import { icons } from '../core/icons';
import { MarkdownView, type TimeRef } from '../project/markdown-view';
import { readPhase } from './phase-reading';

/**
 * Um documento do Roadmap na mesma coluna da visão geral. A fase ganha a apresentação dela (os fatos ao
 * lado, as ondas, o que prova que acabou); ADR, índice e `AGENTS.md` seguem como markdown.
 */
@Component({
  selector: 'app-roadmap-document',
  imports: [MarkdownView, NgTemplateOutlet],
  template: `
    <ng-template #comentar let-at>
      @if (comments()) {
        <button class="comentar" data-testid="block-comment" title="Comentar este trecho na revisão" aria-label="Comentar este trecho na revisão" (click)="comment.emit(at)">
          <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="icons.comment" /></svg>
        </button>
      }
    </ng-template>
    <ng-template #texto let-blocks>
      <app-markdown-view [blocks]="blocks" [times]="true" [resolve]="resolve()" (document)="document.emit($event)" (time)="time.emit($event)" />
    </ng-template>
    <ng-template #feito let-label>
      <span class="feito" role="img" [attr.aria-label]="label" [title]="label"><svg class="icon" viewBox="0 0 24 24"><path [attr.d]="icons.check" /></svg></span>
    </ng-template>

    <div class="colunas">
      @if (reading().facts; as f) {
        <aside class="bloco fatos" aria-label="Sobre a fase" data-testid="phase-facts" [class.marcado]="marked().includes(f.at)">
          <ng-container *ngTemplateOutlet="comentar; context: { $implicit: f.at }" />
          <dl>
            <div>
              <dt>Estado</dt>
              <dd class="estado"><ng-container *ngTemplateOutlet="texto; context: { $implicit: f.state }" /></dd>
            </div>
            <div>
              <dt>Depende de</dt>
              @for (phase of phases(); track phase.label) {
                <dd>
                  @if (phase.path; as path) {
                    <button class="ligacao" (click)="document.emit(path)">{{ phase.label }}</button>
                  } @else {
                    {{ phase.label }}
                  }
                </dd>
              } @empty {
                <dd>Nenhuma fase</dd>
              }
            </div>
            <div>
              <dt>Decisões técnicas</dt>
              @for (adr of adrs(); track adr.number) {
                <dd class="adr">
                  <span class="mono codigo">{{ adr.number }}</span>
                  @if (adr.path; as path) {
                    <button class="ligacao" data-testid="document-link" (click)="document.emit(path)">{{ adr.title }}</button>
                  } @else if (adr.site) {
                    <a class="ligacao" target="_blank" rel="noreferrer" [href]="adr.href" [title]="adr.href">Abrir em {{ adr.site }}</a>
                  } @else if (adr.address) {
                    <span class="endereco">{{ adr.address }}</span>
                  } @else {
                    <span class="fraco">ADR não encontrada</span>
                  }
                </dd>
              } @empty {
                <dd>Nenhuma</dd>
              }
            </div>
          </dl>
        </aside>
      }
      <div class="leitura" data-testid="reading-column">
        @for (part of reading().parts; track part.at; let i = $index) {
          @switch (part.kind) {
            @case ('markdown') {
              <app-markdown-view
                class="parte"
                [class.secao]="part.blocks[0]?.kind === 'heading'"
                [blocks]="part.blocks"
                [times]="true"
                [resolve]="resolve()"
                [comments]="comments()"
                [marked]="marks()[i]!"
                (document)="document.emit($event)"
                (time)="time.emit($event)"
                (comment)="comment.emit(part.at + $event)"
              />
            }
            @case ('goal') {
              <section class="bloco parte objetivo" data-testid="phase-goal" [class.marcado]="marks()[i]!.length">
                <h3 class="leitor">Objetivo</h3>
                <ng-container *ngTemplateOutlet="comentar; context: { $implicit: part.at }" />
                <ng-container *ngTemplateOutlet="texto; context: { $implicit: part.blocks }" />
              </section>
            }
            @case ('wave') {
              <div class="bloco parte linha" data-testid="phase-wave" [class.marcado]="marks()[i]!.length">
                <h4 [title]="'Onda ' + part.number">
                  <span class="leitor">Onda {{ part.number }}: </span>{{ part.number === 1 ? 'Primeiro' : 'Depois' }}
                  @if (part.parallel) {
                    <small>em paralelo</small>
                  }
                </h4>
                <ul>
                  @for (task of part.tasks; track $index) {
                    <li>
                      <span class="mono codigo">{{ task.id }}</span>
                      <div class="texto">
                        <ng-container *ngTemplateOutlet="texto; context: { $implicit: task.text }" />
                        @if (task.after.length) {
                          <p class="fraco">Depois de {{ task.after.join(', ') }}</p>
                        }
                      </div>
                      @if (task.checked) {
                        <ng-container *ngTemplateOutlet="feito; context: { $implicit: 'Feita' }" />
                      }
                    </li>
                  }
                </ul>
                <ng-container *ngTemplateOutlet="comentar; context: { $implicit: part.at }" />
              </div>
            }
            @case ('done') {
              <div class="bloco parte" data-testid="phase-done" [class.marcado]="marks()[i]!.length">
                <ul>
                  @for (item of part.items; track $index) {
                    <li>
                      <div class="texto">
                        <ng-container *ngTemplateOutlet="texto; context: { $implicit: item.text }" />
                        <div class="fraco"><ng-container *ngTemplateOutlet="texto; context: { $implicit: item.check }" /></div>
                      </div>
                      @if (item.checked) {
                        <ng-container *ngTemplateOutlet="feito; context: { $implicit: 'Cumprido' }" />
                      }
                    </li>
                  }
                </ul>
                <ng-container *ngTemplateOutlet="comentar; context: { $implicit: part.at }" />
              </div>
            }
            @case ('requirement') {
              <div class="parte linha requisito" data-testid="phase-requirement">
                <h4><button class="id" title="Ver o requisito" (click)="requirement.emit(part.id)">{{ part.id }}</button></h4>
                <app-markdown-view
                  [blocks]="part.blocks"
                  [times]="true"
                  [resolve]="resolve()"
                  [comments]="comments()"
                  [marked]="marks()[i]!"
                  (document)="document.emit($event)"
                  (time)="time.emit($event)"
                  (comment)="comment.emit(part.at + 1 + $event)"
                />
              </div>
            }
            @case ('foot') {
              <div class="bloco parte rodape" [class.marcado]="marks()[i]!.length">
                <ng-container *ngTemplateOutlet="comentar; context: { $implicit: part.at }" />
                <ng-container *ngTemplateOutlet="texto; context: { $implicit: part.blocks }" />
              </div>
            }
          }
        }
      </div>
    </div>
  `,
  styles: `
    :host {
      display: block;
      overflow-wrap: anywhere;
      container-type: inline-size;
    }
    /* As mesmas colunas da visão geral: a de leitura não muda de lugar ao trocar de página. */
    .colunas {
      display: grid;
      grid-template-columns: minmax(0, 1fr) 272px;
      align-items: start;
      gap: var(--space-6) 72px;
    }
    .leitura {
      grid-area: 1 / 1;
      min-width: 0;
    }
    .fatos {
      --md-font: 400 14px/20px var(--font-sans);
      grid-area: 1 / 2;
    }
    @media (max-width: 1240px) {
      .colunas {
        grid-template-columns: minmax(0, 1fr);
      }
      .leitura,
      .fatos {
        grid-area: auto;
      }
      dl > div {
        grid-template-columns: 136px minmax(0, 1fr);
      }
      dd {
        grid-column: 2;
      }
    }
    @container (max-width: 760px) {
      .colunas {
        grid-template-columns: minmax(0, 1fr);
      }
      .leitura,
      .fatos {
        grid-area: auto;
      }
      dl > div {
        grid-template-columns: 136px minmax(0, 1fr);
      }
      dd {
        grid-column: 2;
      }
    }
    dl,
    dd,
    p,
    ul {
      margin: 0;
      padding: 0;
    }
    dl > div,
    li,
    .linha {
      border-top: 1px solid var(--hair);
    }
    dl > div {
      display: grid;
      align-items: baseline;
      padding: 10px 0;
      font: 400 14px/20px var(--font-sans);
    }
    dt,
    h4 {
      margin: 0 0 2px;
      font: var(--font-caption);
      color: var(--text-muted);
    }
    dd + dd {
      margin-top: 6px;
    }
    .estado::first-letter {
      text-transform: uppercase;
    }
    .adr,
    li {
      display: flex;
      gap: 14px;
    }
    .adr {
      gap: var(--space-2);
    }
    .ligacao {
      padding: 0;
      border: 0;
      background: none;
      color: var(--accent-ink);
      font: inherit;
      text-align: left;
      text-decoration: underline;
      text-decoration-color: var(--border-strong);
      text-underline-offset: 3px;
      cursor: pointer;
    }
    .ligacao:hover {
      text-decoration-color: currentColor;
    }
    .codigo {
      flex: none;
      color: var(--text-muted);
      line-height: 20px;
    }
    .fraco {
      color: var(--text-muted);
    }
    .endereco {
      overflow-wrap: anywhere;
      user-select: text;
    }
    .parte {
      margin-top: var(--space-2);
    }
    .parte:first-child {
      margin-top: 0;
    }
    .objetivo + .parte {
      margin-top: var(--space-4);
    }
    .parte.secao:not(:first-child) {
      margin-top: 40px;
    }
    .objetivo {
      --md-font: 400 17px/27px var(--font-sans);
    }
    .linha {
      display: grid;
      grid-template-columns: 76px minmax(0, 1fr);
    }
    .linha + .linha {
      margin-top: 0;
    }
    h4 {
      padding-top: 12px;
      line-height: 20px;
    }
    small {
      display: block;
      font: inherit;
    }
    ul {
      list-style: none;
      --md-font: 400 14.5px/20px var(--font-sans);
    }
    li {
      padding: var(--space-3) 0;
      font: 400 14.5px/20px var(--font-sans);
    }
    .linha li:first-child {
      border-top: 0;
    }
    .texto {
      flex: 1;
      min-width: 0;
    }
    .feito {
      flex: none;
      color: var(--success);
    }
    .requisito {
      --md-font: 400 14.5px/22px var(--font-sans);
      padding-bottom: var(--space-3);
    }
    .requisito > app-markdown-view {
      padding-top: 11px;
    }
    .id {
      padding: 1px 6px;
      border: 0;
      border-radius: var(--radius-sm);
      background: var(--hover);
      color: var(--text-muted);
      font: 400 12px/18px var(--font-mono);
      white-space: nowrap;
      cursor: pointer;
    }
    .id:hover {
      background: var(--selected);
      color: var(--text);
    }
    .rodape {
      --md-font: var(--font-caption);
      color: var(--text-muted);
    }
    .parte:not(.rodape) + .rodape {
      margin-top: 40px;
      padding-top: var(--space-4);
      border-top: 1px solid var(--hair);
    }
    /* O botão e o filete da revisão, iguais aos do documento em markdown. */
    .bloco {
      position: relative;
    }
    .comentar {
      position: absolute;
      top: 0;
      right: calc(-1 * clamp(16px, 4vw, 30px));
      display: grid;
      place-items: center;
      width: 22px;
      height: 22px;
      padding: 0;
      border: 0;
      border-radius: var(--radius-sm);
      background: transparent;
      color: var(--text-subtle);
      opacity: 0;
      cursor: pointer;
    }
    .linha > .comentar {
      top: 11px;
    }
    .bloco:hover > .comentar,
    .comentar:focus-visible {
      opacity: 1;
    }
    .comentar:hover {
      background: var(--hover);
      color: var(--text);
    }
    .comentar svg {
      width: 14px;
      height: 14px;
    }
    .marcado::before {
      content: '';
      position: absolute;
      top: 2px;
      bottom: 2px;
      left: -12px;
      width: 2px;
      border-radius: 1px;
      background: var(--accent);
    }
    .marcado > .comentar {
      opacity: 1;
      color: var(--accent-ink);
    }
  `,
})
export class RoadmapDocument {
  protected readonly icons = icons;
  readonly blocks = input.required<Block[]>();
  /** Os documentos da etapa: dão o título das fases e das ADRs que esta fase cita. */
  readonly docs = input.required<readonly StageDocument[]>();
  readonly resolve = input.required<(href: string) => string | null>();
  readonly comments = input(false);
  /** Os blocos do arquivo que já têm comentário na revisão. */
  readonly marked = input<readonly number[]>([]);
  readonly document = output<string>();
  readonly requirement = output<string>();
  readonly time = output<TimeRef>();
  /** Pediram para comentar um trecho: a posição dele em `blocks`. */
  readonly comment = output<number>();

  protected readonly reading = computed(() => readPhase(this.blocks()));
  /** Por pedaço, os blocos dele que têm comentário, contados a partir do primeiro que ele mostra. */
  protected readonly marks = computed(() => this.reading().parts.map((part) => {
    const from = part.kind === 'requirement' ? part.at + 1 : part.at;
    const size = 'blocks' in part ? part.blocks.length : 1;
    return this.marked().flatMap((at) => (at >= from && at < from + size ? [at - from] : []));
  }));
  protected readonly phases = computed(() => (this.reading().facts?.dependsOn ?? []).map((number) => {
    const doc = this.docs().find((d) => d.path.startsWith(`fase-${number}-`));
    return { path: doc?.path, label: (doc && heading(doc)) ?? `Fase ${number}` };
  }));
  protected readonly adrs = computed(() => (this.reading().facts?.adrs ?? []).map(({ number, href }) => {
    const path = this.resolve()(href);
    const doc = this.docs().find((d) => d.path === path);
    const web = path ? null : webUrl(href);
    // A janela só abre https (lockNavigation): em http, o endereço aparece sem virar link.
    const secure = web?.protocol === 'https:';
    return { number, href, path, site: web && secure ? web.host : null, address: web && !secure ? href : null, title: (doc && heading(doc)?.replace(/^\d+\. /, '')) ?? number };
  }));
}

/** Null em caminho do projeto, endereço quebrado ou outro protocolo. */
function webUrl(href: string): URL | null {
  return /^https?:/i.test(href) && URL.canParse(href) ? new URL(href) : null;
}

function heading(doc: StageDocument): string | undefined {
  return /^# (.+)$/m.exec(doc.content)?.[1];
}
