/// <reference lib="dom" />
import '@angular/compiler';
import { createComponent, createEnvironmentInjector, Injector, Input, RendererFactory2, type EnvironmentInjector, type Renderer2 } from '@angular/core';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { parseMarkdown } from '../../../shared/markdown';
import { MarkdownView } from './markdown-view';

// O `ng build` declara os `input()` do componente; sem ele, o Angular só os conhece por este decorador.
Input({ isSignal: true, alias: 'blocks' } as Input)(MarkdownView.prototype, 'blocks');

/** Um nó do documento desenhado, o bastante para o Angular montar o componente sem navegador. */
class Drawn {
  parent: Drawn | null = null;
  readonly children: Drawn[] = [];
  readonly attributes = new Map<string, string>();
  readonly styles = new Map<string, unknown>();
  constructor(readonly tag: string, public text = '') {}

  insert(child: Drawn, before: Drawn | null = null): void {
    child.remove();
    child.parent = this;
    this.children.splice(before ? this.children.indexOf(before) : this.children.length, 0, child);
  }

  remove(): void {
    this.parent?.children.splice(this.parent.children.indexOf(this), 1);
    this.parent = null;
  }
}

const renderer = {
  data: {},
  destroy: () => undefined,
  createElement: (tag: string) => new Drawn(tag),
  createComment: () => new Drawn('#comment'),
  createText: (text: string) => new Drawn('#text', text),
  appendChild: (parent: Drawn, child: Drawn) => parent.insert(child),
  insertBefore: (parent: Drawn, child: Drawn, before: Drawn | null) => parent.insert(child, before),
  removeChild: (_: Drawn | null, child: Drawn) => child.remove(),
  selectRootElement: (root: Drawn) => root,
  parentNode: (node: Drawn) => node.parent,
  nextSibling: (node: Drawn) => node.parent?.children[node.parent.children.indexOf(node) + 1] ?? null,
  setAttribute: (node: Drawn, name: string, value: string) => node.attributes.set(name, value),
  removeAttribute: (node: Drawn, name: string) => node.attributes.delete(name),
  addClass: () => undefined,
  removeClass: () => undefined,
  setStyle: (node: Drawn, name: string, value: unknown) => node.styles.set(name, value),
  removeStyle: (node: Drawn, name: string) => node.styles.delete(name),
  setProperty: () => undefined,
  setValue: (node: Drawn, text: string) => (node.text = text),
  listen: () => () => undefined,
} as unknown as Renderer2;

function draw(source: string): Drawn {
  const environmentInjector = createEnvironmentInjector(
    [{ provide: RendererFactory2, useValue: { createRenderer: () => renderer } }],
    Injector.NULL as EnvironmentInjector,
  );
  const root = new Drawn('app-markdown-view');
  const view = createComponent(MarkdownView, { environmentInjector, hostElement: root as unknown as Element });
  view.setInput('blocks', parseMarkdown(source));
  view.changeDetectorRef.detectChanges();
  return root;
}

/** As listas e os textos na ordem da tela, sem recursão: a prova não pode estourar a pilha no lugar do componente. */
function read(root: Drawn): { text: string; depth: number; tag: string; level: string | null; margin: unknown }[] {
  const out: ReturnType<typeof read> = [];
  const pending = [{ node: root, depth: 0, list: null as Drawn | null }];
  for (let next = pending.pop(); next; next = pending.pop()) {
    const { node, depth, list } = next;
    const inside = node.tag === 'ul' || node.tag === 'ol';
    if (node.tag === '#text' && node.text.trim()) out.push({ text: node.text.trim(), depth, tag: list?.tag ?? 'p', level: list?.attributes.get('data-nivel') ?? null, margin: list?.styles.get('margin-left') ?? null });
    for (const child of [...node.children].reverse()) pending.push({ node: child, depth: depth + Number(inside), list: inside ? node : list });
  }
  return out;
}

describe('a lista na tela', () => {
  // O Angular pergunta pelo documento antes de montar; quem desenha é o `renderer`.
  beforeAll(() => void vi.stubGlobal('document', { head: {} }));
  afterAll(() => void vi.unstubAllGlobals());

  it('a sublista depois de linha em branco fica recuada e com o marcador dela', () => {
    expect(read(draw('1. Preparar\n\n   1. Criar\n   2. Configurar\n\n2. Publicar\n   - p\n\n     1. q'))).toEqual([
      { text: 'Preparar', depth: 1, tag: 'ol', level: null, margin: null },
      { text: 'Criar', depth: 1, tag: 'ol', level: '1', margin: '22px' },
      { text: 'Configurar', depth: 1, tag: 'ol', level: '1', margin: '22px' },
      { text: 'Publicar', depth: 1, tag: 'ol', level: null, margin: null },
      { text: 'p', depth: 2, tag: 'ul', level: null, margin: null },
      { text: 'q', depth: 1, tag: 'ol', level: '2', margin: '44px' },
    ]);
  });

  it.each([
    ['marcadores', (i: number) => `${'  '.repeat(i)}- n${i}`, '\n'],
    ['números', (i: number) => `${'   '.repeat(i)}1. n${i}`, '\n'],
    ['marcadores e números', (i: number) => `${'   '.repeat(i)}${i % 2 ? '1.' : '-'} n${i}`, '\n'],
    ['linha em branco entre os itens', (i: number) => `${'  '.repeat(i)}- n${i}`, '\n\n'],
  ])('uma lista funda aparece inteira, sem espremer o texto, e o que vem depois também: %s', (_, line, gap) => {
    for (const levels of [10, 11, 100, 300, 1500]) {
      const shown = read(draw(`${Array.from({ length: levels }, (_, i) => line(i)).join(gap)}\n\n# Depois\n\nfim`));
      expect(shown.map((s) => s.text)).toEqual([...Array.from({ length: levels }, (_, i) => `n${i}`), 'Depois', 'fim']);
      // O recuo de fora e o aninhamento somam no máximo dez níveis.
      expect(Math.max(...shown.map((s) => s.depth + Number(s.level ?? 0)))).toBe(10);
    }
  });
});
