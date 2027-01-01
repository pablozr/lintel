import '@angular/compiler';
import { Injector, runInInjectionContext, signal } from '@angular/core';
import { expect, it } from 'vitest';
import { parseMarkdown } from '../../../shared/markdown';
import { RoadmapDocument } from './roadmap-document';

const PHASE = `Estado: não iniciada  
Depende de: 1, 7  
ADRs: [0001](../adr/0001-fila.md), 0009

## Requisitos

### RF-02

O gerente deve aprovar.

- Um gesto basta.
`;

function open(source: string, marked: number[] = []) {
  const component = runInInjectionContext(Injector.create({ providers: [] }), () => new RoadmapDocument());
  const docs = [{ path: 'fase-1-base.md', content: '# Fase 1: Base\n' }, { path: 'fase-10-x.md', content: '# Fase 10: X\n' }, { path: 'adr/0001-fila.md', content: '# 0001. Usar uma fila\n' }];
  Object.assign(component, { blocks: signal(parseMarkdown(source)), docs: signal(docs), marked: signal(marked), resolve: signal((href: string) => (href ? href.replace('../', '') : null)) });
  return component;
}

it('chama a fase e a ADR pelo título, e mostra o número de quem não tem arquivo', () => {
  const component = open(PHASE);
  expect(component['phases']()).toEqual([{ path: 'fase-1-base.md', label: 'Fase 1: Base' }, { path: undefined, label: 'Fase 7' }]);
  expect(component['adrs']()).toEqual([{ number: '0001', href: '../adr/0001-fila.md', path: 'adr/0001-fila.md', title: 'Usar uma fila', site: null, address: null }, { number: '0009', href: '', path: null, title: '0009', site: null, address: null }]);
});

it('a ADR de fora do projeto só vira link em https, o que a janela abre; em http mostra o endereço', () => {
  const component = open(PHASE.replace('0009', '[0100](https://wiki.example.com/adr/0100), [0101](https://%), [0102](file:///c:/x), [0103](http://intranet.local/adr)'));
  Object.assign(component, { resolve: signal(() => null) });
  expect(component['adrs']().map((a) => [a.number, a.path, a.site, a.address])).toEqual([
    ['0001', null, null, null], ['0100', null, 'wiki.example.com', null], ['0101', null, null, null], ['0102', null, null, null],
    ['0103', null, null, 'http://intranet.local/adr'],
  ]);
});

it('o comentário da revisão marca o trecho certo dentro do pedaço dele', () => {
  // 0 são os fatos, 1 o título "Requisitos", 2 o RF-02, 3 o texto dele e 4 a lista.
  const component = open(PHASE, [1, 4]);
  expect(component['reading']().parts.map((p) => p.kind)).toEqual(['markdown', 'requirement']);
  expect(component['marks']()).toEqual([[0], [1]]);
});
