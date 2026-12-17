import { NgTemplateOutlet } from '@angular/common';
import { Component, input } from '@angular/core';
import type { Block } from '../core/markdown';

/** Mostra os blocos de `parseMarkdown` com os tipos do DESIGN.md. Só texto: nada vira HTML. */
@Component({
  selector: 'app-markdown-view',
  imports: [NgTemplateOutlet],
  template: `
    <ng-template #inline let-parts>
      @for (part of parts; track $index) {
        @switch (part.kind) {
          @case ('code') {
            <code>{{ part.text }}</code>
          }
          @case ('strong') {
            <strong>{{ part.text }}</strong>
          }
          @case ('em') {
            <em>{{ part.text }}</em>
          }
          @default {
            {{ part.text }}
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
  `,
})
export class MarkdownView {
  readonly blocks = input.required<Block[]>();
}
