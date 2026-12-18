import { NgTemplateOutlet } from '@angular/common';
import { Component, input, output } from '@angular/core';
import { icons } from '../core/icons';
import { humanizeMeetingIds, meetingBefore } from '../core/format';
import type { Block } from '../../../shared/markdown';

/** Um tempo de reunião: `mm:ss` ou `h:mm:ss`. */
const CLOCK = /^(?:\d+:)?\d{1,2}:\d{2}$/;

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
        @switch (part.kind) {
          @case ('code') {
            @if (times() && isClock(part.text)) {
              <button class="tempo" data-testid="note-time" [title]="'Ouvir a reunião de ' + part.text" (click)="time.emit({ seconds: seconds(part.text), meeting: meetingBefore(parts, $index) })">
                <svg viewBox="0 0 24 24"><path [attr.d]="icons.play" /></svg>{{ part.text }}
              </button>
            } @else {
              <code>{{ part.text }}</code>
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
          @default {
            {{ human(part.text) }}
          }
        }
      }
    </ng-template>

    @for (block of blocks(); track $index) {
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
          <blockquote><ng-container *ngTemplateOutlet="inline; context: { $implicit: block.inline }" /></blockquote>
        }
        @case ('list') {
          @if (block.ordered) {
            <ol>
              @for (item of block.items; track $index) {
                <li><ng-container *ngTemplateOutlet="inline; context: { $implicit: item }" /></li>
              }
            </ol>
          } @else {
            <ul>
              @for (item of block.items; track $index) {
                <li><ng-container *ngTemplateOutlet="inline; context: { $implicit: item }" /></li>
              }
            </ul>
          }
        }
        @case ('code') {
          <pre class="mono">{{ block.text }}</pre>
        }
        @case ('rule') {
          <hr />
        }
      }
    }
  `,
  styles: `
    :host {
      display: block;
      font-size: 13px;
      line-height: 19px;
    }
    p,
    ul,
    ol,
    pre,
    blockquote {
      margin: 0 0 var(--space-3);
    }
    ul,
    ol {
      padding-left: 18px;
    }
    li {
      margin: 3px 0;
    }
    .titulo {
      margin: var(--space-4) 0 var(--space-2);
      padding-top: var(--space-3);
      border-top: 1px solid var(--hair);
      font: 600 14px/20px var(--font-sans);
      letter-spacing: -0.01em;
    }
    .titulo.menor {
      border-top: 0;
      padding-top: 0;
      font: var(--font-ui);
      color: var(--text-muted);
    }
    code {
      padding: 0 4px;
      border-radius: var(--radius-sm);
      background: var(--hair);
      font: 500 12px/18px var(--font-mono);
    }
    .tempo {
      display: inline-flex;
      align-items: center;
      gap: 3px;
      height: 20px;
      padding: 0 6px 0 4px;
      border: 1px solid var(--hair);
      border-radius: var(--radius-sm);
      background: var(--hair);
      color: var(--text);
      font: 500 12px/18px var(--font-mono);
      font-variant-numeric: tabular-nums;
      vertical-align: 1px;
      cursor: pointer;
      transition:
        background var(--motion-fast) var(--motion-easing),
        border-color var(--motion-fast) var(--motion-easing);
    }
    .tempo:hover {
      background: var(--hover);
      border-color: var(--border-strong);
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
    }
    pre {
      padding: var(--space-2) var(--space-3);
      border-radius: var(--radius-md);
      background: var(--hair);
      overflow-x: auto;
      font-size: 12px;
      line-height: 18px;
    }
    blockquote {
      padding-left: var(--space-3);
      border-left: 2px solid var(--border-strong);
      color: var(--text-muted);
    }
    hr {
      border: 0;
      border-top: 1px solid var(--hair);
      margin: var(--space-4) 0;
    }
    strong {
      font-weight: 600;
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
  /** O id da reunião no texto (`2026-12-17-1430`) aparece como no resto do app: "reunião de ontem, 14:30". */
  protected readonly human = (text: string) => humanizeMeetingIds(text);
  readonly blocks = input.required<Block[]>();
  /**
   * Os tempos em código (`12:34`) viram botão: as notas de uma reunião e a origem de um requisito
   * levam ao trecho do áudio.
   */
  readonly times = input(false);
  /** Clicaram num tempo: os segundos dele e a reunião citada antes, se houver. */
  readonly time = output<TimeRef>();

  protected isClock(text: string): boolean {
    return CLOCK.test(text);
  }

  protected seconds(text: string): number {
    return text.split(':').reduce((total, part) => total * 60 + Number(part), 0);
  }
}
