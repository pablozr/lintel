import { expect, it } from 'vitest';
import { checkCoverage, coverageLists } from './coverage';

it('mantém a primeira fala do mesmo segundo e relê a transcrição em cada consulta', () => {
  const segments = Array.from({ length: 12 }, (_, i) => ({
    clock: '00:' + (10 + i),
    speaker: 'Ana',
    text: 'Fala ' + i,
  }));
  const meetings = new Map([['reunião', segments]]);
  const gaps = segments.map(({ clock, speaker }) => ({
    origin: { meeting: 'reunião', time: clock, speaker },
    request: 'Avisar',
  }));
  segments.push({ clock: '00:21', speaker: 'Bia', text: 'Outra' });
  const requirements = { project: '', functional: [], nonFunctional: [], rules: [], glossary: [], questions: [], removed: [] };
  const decisions = [{ ...gaps[11]!, decision: 'nao' as const, citations: 0 }];
  const load = () => coverageLists(gaps, decisions, requirements, meetings);
  expect(checkCoverage(gaps, meetings)).toEqual([]);
  expect(load().dismissed[0]?.quote).toBe('Fala 11');
  segments[11]!.text = 'Corrigida';
  expect(load().dismissed[0]?.quote).toBe('Corrigida');
});
