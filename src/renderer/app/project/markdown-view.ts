import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, input, output } from '@angular/core';
import { icons } from '../core/icons';
import { clockSeconds, humanizeMeetingIds, meetingBefore } from '../core/format';
import { listRuns, listTree, type Block, type Inline } from '../../../shared/markdown';

/** Um tempo de reunião: `mm:ss` ou `h:mm:ss`. */
const CLOCK = /^(?:\d+:)?\d{1,2}:\d{2}$/;

/** O recuo de um nível de lista: o `padding-left` de `ul, ol` mais o de `li`. */
const LIST_INDENT = 22;

/** Um tempo clicado e a reunião dele, quando o texto antes do tempo a cita (a origem de um requisito). */
export interface TimeRef {
  seconds: number;
  meeting: string | null;
}

/** Mostra os blocos de `parseMarkdown` com os tipos do DESIGN.md. Só texto: nada vira HTML. */
@Component({
  selector: 'app-markdown-view',
  imports: [NgTemplateOutlet],
  template: `
    <ng-template #inline let-parts>
      @for (part of parts; track $index) {
        @if (part.del) {
          <s><ng-container *ngTemplateOutlet="trecho; context: { $implicit: part, parts, index: $index }" /></s>
        } @else {
          <ng-container *ngTemplateOutlet="trecho; context: { $implicit: part, parts, index: $index }" />
        }
      }
    </ng-template>

    <ng-template #trecho let-part let-parts="parts" let-index="index">
        @switch (part.kind) {
          @case ('code') {
            @if (times() && isClock(part.text)) {
              <button class="tempo" data-testid="note-time" [title]="'Ouvir a reunião de ' + part.text" (click)="time.emit({ seconds: clockSeconds(part.text), meeting: meetingBefore(parts, index) })">
                <svg viewBox="0 0 24 24"><path [attr.d]="icons.play" /></svg>{{ part.text }}
              </button>
            } @else {
              <code [class.peso]="part.strong">{{ part.text }}</code>
            }
          }
          @case ('strong') {
            <strong>{{ human(part.text) }}</strong>
          }
          @case ('em') {
            <em>{{ human(part.text) }}</em>
          }
          @case ('mark') {
            <span class="nota" title="Das suas notas">{{ human(part.text) }}</span>
          }
          @case ('link') {
            <ng-container *ngTemplateOutlet="ligacao; context: { $implicit: part }" />
          }
          @case ('image') {
            <!-- Nunca é baixada: quem escreveu o documento não pode fazer o app buscar um endereço. -->
            <span>Imagem: </span>
            <ng-container *ngTemplateOutlet="ligacao; context: { $implicit: part }" />
          }
          @default {
            <ng-container>{{ human(part.text) }}</ng-container>
          }
        }
    </ng-template>

    <ng-template #ligacao let-part>
      @if (external(part.href)) {
        <a [class.peso]="part.strong" [href]="part.href" target="_blank" rel="noreferrer" [title]="part.href">{{ part.text }}</a>
      } @else if (resolve()(part.href ?? ''); as path) {
        <button class="ligacao" [class.peso]="part.strong" data-testid="document-link" (click)="document.emit(path)">{{ part.text }}</button>
      } @else {
        <span [class.peso]="part.strong">{{ part.text }}{{ address(part) }}</span>
      }
    </ng-template>

    <ng-template #listas let-runs>
      @for (run of runs; track $index) {
        @if (run.start === null) {
          <ul [attr.data-nivel]="run.indent || null" [style.margin-left.px]="run.indent ? run.indent * LIST_INDENT : null"><ng-container *ngTemplateOutlet="itens; context: { $implicit: run.nodes }" /></ul>
        } @else {
          <ol [attr.data-nivel]="run.indent || null" [style.margin-left.px]="run.indent ? run.indent * LIST_INDENT : null" [attr.start]="run.start === 1 ? null : run.start"><ng-container *ngTemplateOutlet="itens; context: { $implicit: run.nodes }" /></ol>
        }
      }
    </ng-template>

    <ng-template #itens let-nodes>
      @for (node of nodes; track $index) {
        <li [class.tarefa]="node.checked !== null">
          @if (node.checked !== null) {
            <span class="caixa" role="img" [attr.aria-label]="node.checked ? 'Feita' : 'Por fazer'">
              @if (node.checked) {
                <svg class="icon" viewBox="0 0 24 24"><path [attr.d]="icons.check" /></svg>
              }
            </span>
          }
          <ng-container *ngTemplateOutlet="inline; context: { $implicit: node.item }" />
          @if (node.children.length) {
            <ng-container *ngTemplateOutlet="listas; context: { $implicit: listRuns(node.children) }" />
          }
        </li>
      }
    </ng-template>

    @for (block of blocks(); track $index; let i = $index) {
      <div class="bloco" [class.marcado]="marked().includes(i)">
      @if (comments() && block.kind !== 'rule') {
        <button
          class="comentar"
          data-testid="block-comment"
          title="Comentar este trecho na revisão"
          aria-label="Comentar este trecho na revisão"
          (click)="comment.emit(i)"
        >
          <svg class="icon" viewBox="0 0 24 24"><path [attr.d]="icons.comment" /></svg>
        </button>
      }
      @switch (block.kind) {
        @case ('heading') {
          <p class="titulo" role="heading" [attr.aria-level]="block.level + 1" [class.menor]="block.level > 2">
            <ng-container *ngTemplateOutlet="inline; context: { $implicit: block.inline }" />
          </p>
        }
        @case ('paragraph') {
          <p><ng-container *ngTemplateOutlet="inline; context: { $implicit: block.inline }" /></p>
        }
        @case ('quote') {
          <blockquote><app-markdown-view [blocks]="block.blocks" [times]="times()" [resolve]="resolve()" (time)="time.emit($event)" (document)="document.emit($event)" /></blockquote>
        }
        @case ('list') {
          <ng-container *ngTemplateOutlet="listas; context: { $implicit: trees()[i] }" />
        }
        @case ('table') {
          <!-- A tabela larga rola sozinha; com foco, as setas a rolam. -->
          <div class="tabela" role="region" aria-label="Tabela" tabindex="0">
            <table>
              <thead>
                <tr>
                  @for (cell of block.header; track $index) {
                    <th scope="col"><ng-container *ngTemplateOutlet="inline; context: { $implicit: cell }" /></th>
                  }
                </tr>
              </thead>
              <tbody>
                @for (row of block.rows; track $index) {
                  <tr>
                    @for (cell of row; track $index) {
                      <td><ng-container *ngTemplateOutlet="inline; context: { $implicit: cell }" /></td>
                    }
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
        @case ('code') {
          <pre class="mono">{{ block.text }}</pre>
        }
        @case ('rule') {
          <hr />
        }
      }
      </div>
    }
  `,
  styles: `
    :host {
      display: block;
      /* O documento lê em 15/24; a conversa pede o corpo dela por --md-font. */
      font: var(--md-font, 400 15px/24px var(--font-sans));
    }
    .bloco:last-child > :last-child {
      margin-bottom: 0;
    }
    /* Resposta chegando: o cursor segue a última palavra. */
    :host(.escrevendo) .bloco:last-child :is(p, li:last-child:not(:has(li), li:not(:last-child) li)):not(blockquote *)::after {
      content: '';
      display: inline-block;
      width: 7px;
      height: 15px;
      margin-left: 2px;
      vertical-align: -2px;
      border-radius: 1px;
      background: var(--accent);
      animation: piscar 1s steps(1) infinite;
    }
    @keyframes piscar {
      50% {
        opacity: 0;
      }
    }
    p,
    ul,
    ol,
    pre,
    blockquote,
    .tabela {
      margin: 0 0 var(--space-4);
    }
    li > :is(ul, ol) {
      margin: 0;
    }
    ul,
    ol {
      padding-left: 20px;
    }
    /* A sublista que uma linha em branco separou da lista de fora: o marcador é o do nível dela. */
    ul[data-nivel] {
      list-style-type: circle;
    }
    ul[data-nivel]:not([data-nivel='1']),
    [data-nivel] ul {
      list-style-type: square;
    }
    /* Voltou de nível sem linha em branco: segue colada, como os outros itens. */
    .bloco > [data-nivel]:not(:last-child) {
      margin-bottom: 0;
    }
    li {
      margin: 6px 0;
      padding-left: 2px;
    }
    li::marker {
      color: var(--text-subtle);
    }
    /* A quebra de linha que o autor pediu. */
    p {
      white-space: pre-line;
    }
    .tarefa {
      position: relative;
      list-style: none;
    }
    .caixa {
      position: absolute;
      top: 5px;
      left: -20px;
      display: grid;
      place-items: center;
      width: 14px;
      height: 14px;
      border: 1px solid var(--border-strong);
      border-radius: var(--radius-sm);
    }
    .caixa .icon {
      width: 10px;
      height: 10px;
    }
    a,
    .ligacao {
      color: var(--accent-ink);
    }
    .ligacao {
      padding: 0;
      border: 0;
      background: none;
      font: inherit;
      text-decoration: underline;
      cursor: pointer;
    }
    .titulo {
      margin: var(--space-8) 0 var(--space-2);
      font: var(--md-secao, 600 18px/24px var(--font-sans));
      letter-spacing: -0.018em;
    }
    .titulo.menor {
      margin-top: 20px;
      font: var(--md-item, 600 15px/22px var(--font-sans));
      letter-spacing: -0.01em;
    }
    .bloco:first-child .titulo {
      margin-top: 0;
    }
    code {
      padding: 0 3px;
      margin: 0 -1px;
      border-radius: var(--radius-sm);
      background: var(--hair);
      font: 500 0.88em/1.5 var(--font-mono);
    }
    .tempo {
      display: inline-flex;
      align-items: center;
      gap: 3px;
      height: 20px;
      padding: 0 6px 0 4px;
      border: 0;
      border-radius: var(--radius-sm);
      background: var(--hover);
      color: var(--text-muted);
      font: 500 12px/18px var(--font-mono);
      font-variant-numeric: tabular-nums;
      vertical-align: 1px;
      cursor: pointer;
      transition:
        background var(--motion-fast) var(--motion-easing),
        color var(--motion-fast) var(--motion-easing);
    }
    .tempo:hover {
      background: var(--selected);
      color: var(--text);
    }
    .tempo svg {
      width: 10px;
      height: 10px;
      fill: currentColor;
    }
    @media (prefers-reduced-motion: reduce) {
      .tempo {
        transition: none;
      }
      :host(.escrevendo) .bloco:last-child :is(p, li:last-child:not(:has(li), li:not(:last-child) li)):not(blockquote *)::after {
        animation: none;
      }
    }
    pre {
      padding: var(--space-2) var(--space-3);
      border-radius: var(--radius-md);
      background: var(--hair);
      overflow-x: auto;
      font-size: 12px;
      line-height: 20px;
    }
    blockquote {
      padding-left: var(--space-3);
      border-left: 2px solid var(--border-strong);
      color: var(--text-muted);
    }
    .tabela {
      overflow-x: auto;
      border: 1px solid var(--hair);
      border-radius: var(--radius-md);
    }
    table {
      width: 100%;
      border-collapse: collapse;
      font: 400 13px/20px var(--font-sans);
      font-variant-numeric: tabular-nums;
    }
    th,
    td {
      min-width: 96px;
      padding: var(--space-2) var(--space-3);
      text-align: left;
      vertical-align: top;
    }
    th {
      background: var(--hover);
      font-weight: 600;
    }
    td {
      border-top: 1px solid var(--hair);
    }
    hr {
      border: 0;
      border-top: 1px solid var(--hair);
      margin: var(--space-4) 0;
    }
    strong,
    .peso {
      font-weight: 600;
    }
    s .ligacao {
      text-decoration: underline line-through;
    }
    /* O botão de comentar fica na margem direita do bloco e aparece com o mouse em cima. */
    .bloco {
      position: relative;
    }
    .comentar {
      position: absolute;
      top: 0;
      /* Nunca passa do recuo da folha: com a tela muito ampliada, ele fazia o documento rolar de lado. */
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
    .bloco:hover .comentar,
    .comentar:focus-visible {
      opacity: 1;
    }
    .comentar:hover {
      --text-subtle: var(--text-muted);
      background: var(--hover);
      color: var(--text);
    }
    .comentar svg {
      width: 14px;
      height: 14px;
    }
    /* Bloco com comentário na revisão: um filete na margem esquerda. */
    .bloco.marcado::before {
      content: '';
      position: absolute;
      top: 2px;
      bottom: 2px;
      left: -12px;
      width: 2px;
      border-radius: 1px;
      background: var(--accent);
    }
    .bloco.marcado .comentar {
      opacity: 1;
      color: var(--accent-ink);
    }
    /* O que veio das notas do usuário; o resto da ata é da IA. */
    .nota {
      color: var(--accent-ink);
      font-weight: 500;
    }
  `,
})
export class MarkdownView {
  protected readonly icons = icons;
  protected readonly meetingBefore = meetingBefore;
  protected readonly clockSeconds = clockSeconds;
  /** O id da reunião no texto (`2026-12-17-1430`) aparece como no resto do app: "reunião de ontem, 14:30". */
  protected readonly human = (text: string) => humanizeMeetingIds(text);
  readonly blocks = input.required<Block[]>();
  protected readonly trees = computed(() => this.blocks().map((block) => (block.kind === 'list' ? listRuns(listTree(block)) : [])));
  protected readonly listRuns = listRuns;
  protected readonly LIST_INDENT = LIST_INDENT;
  /**
   * Os tempos em código (`12:34`) viram botão: as notas de uma reunião e a origem de um requisito
   * levam ao trecho do áudio.
   */
  readonly times = input(false);
  /** Clicaram num tempo: os segundos dele e a reunião citada antes, se houver. */
  readonly time = output<TimeRef>();
  /** O documento a que um link relativo leva; null deixa o link como texto. */
  readonly resolve = input<(href: string) => string | null>(() => null);
  /** Clicaram num link para outro documento: o que `resolve` devolveu. */
  readonly document = output<string>();
  /** Cada bloco ganha o botão de comentar da revisão em lote. */
  readonly comments = input(false);
  /** Os blocos que já têm comentário na revisão. */
  readonly marked = input<readonly number[]>([]);
  /** Pediram para comentar um bloco: a posição dele em `blocks`. */
  readonly comment = output<number>();

  protected isClock(text: string): boolean {
    return CLOCK.test(text);
  }

  /** A janela só abre https (`lockNavigation`): qualquer outro endereço não pode parecer que abre. */
  protected external(href = ''): boolean {
    return /^https:\/\//i.test(href) && URL.canParse(href);
  }

  /** O endereço de fora que não abre, para quem lê poder copiar. */
  protected address({ text, href = '' }: Inline): string {
    return /^https?:\/\//i.test(href) && href !== text ? ` (${href})` : '';
  }
}
