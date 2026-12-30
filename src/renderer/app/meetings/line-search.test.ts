import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SearchInput, SearchResult } from '../../../shared/contracts';
import { LineSearch } from './line-search';

const input = (text: string): SearchInput => ({ text, speaker: null, from: null, to: null });
const result = (excerpt: string): SearchResult => ({ hits: [{ excerpt } as SearchResult['hits'][number]], more: false, speakers: ['Ana'] });

describe('LineSearch', () => {
  let asked: { text: string; answer: (result: SearchResult) => void; fail: (error: Error) => void }[];
  let errors: unknown[];
  let search: LineSearch;

  beforeEach(() => {
    vi.useFakeTimers();
    asked = [];
    errors = [];
    const api = {
      meetings: ({ text }: SearchInput) =>
        new Promise<SearchResult>((answer, fail) => asked.push({ text, answer, fail })),
    };
    search = new LineSearch(api, (error) => errors.push(error));
  });

  afterEach(() => vi.useRealTimers());

  it('só pergunta depois de parar de digitar', async () => {
    search.ask(input('d'));
    search.ask(input('de'));
    await vi.runAllTimersAsync();
    expect(asked.map((a) => a.text)).toEqual(['de']);
    expect(search.pending()).toBe(true);
    asked[0]!.answer(result('de'));
    await vi.runAllTimersAsync();
    expect(search.pending()).toBe(false);
    expect(search.result().hits[0]!.excerpt).toBe('de');
  });

  it('uma resposta antiga não substitui a nova', async () => {
    search.ask(input('velha'));
    await vi.runAllTimersAsync();
    search.ask(input('nova'));
    await vi.runAllTimersAsync();
    asked[1]!.answer(result('nova'));
    asked[0]!.answer(result('velha'));
    await vi.runAllTimersAsync();
    expect(search.result().hits[0]!.excerpt).toBe('nova');
  });

  it('mudar o pedido tira as falas antigas da lista e mantém os falantes do filtro', async () => {
    search.ask(input('a'));
    await vi.runAllTimersAsync();
    asked[0]!.answer(result('a'));
    await vi.runAllTimersAsync();
    search.ask(input('ab'));
    expect(search.result()).toEqual({ hits: [], more: false, speakers: ['Ana'] });
  });

  it('parar descarta a resposta e o erro que ainda vierem', async () => {
    search.ask(input('a'));
    await vi.runAllTimersAsync();
    search.stop();
    asked[0]!.fail(new Error('tarde'));
    await vi.runAllTimersAsync();
    expect(errors).toEqual([]);
    expect(search.pending()).toBe(false);
  });

  it('o erro da busca atual chega à tela', async () => {
    search.ask(input('a'));
    await vi.runAllTimersAsync();
    asked[0]!.fail(new Error('quebrou'));
    await vi.runAllTimersAsync();
    expect(errors).toHaveLength(1);
    expect(search.pending()).toBe(false);
  });
});
