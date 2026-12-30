import type { SearchInput, SearchResult } from '../../../../shared/contracts';
import { searchExcerpt, searchPeriod, searchTerms } from '../domain/search';
import type { SearchDeps } from '../ports/search';
import { syncSearchIndex } from './sync-search-index';

const MAX_HITS = 50;

/** As falas de todos os projetos, arquivados inclusive, depois de acertar o índice com as pastas. */
export async function searchMeetings(deps: SearchDeps, input: SearchInput): Promise<SearchResult> {
  await syncSearchIndex(deps);
  const terms = searchTerms(input.text);
  const period = searchPeriod(input.from, input.to);
  const asked = terms.length > 0 || !!(input.speaker || period.from || period.until);
  const found = asked ? deps.index.find({ terms, speaker: input.speaker, ...period, limit: MAX_HITS + 1 }) : [];
  const projects = new Map(deps.projects().map((p) => [p.id, p]));
  const hits = found.slice(0, MAX_HITS).flatMap(({ startMs, ...line }) => {
    const project = projects.get(line.projectId);
    if (!project) return [];
    const excerpt = searchExcerpt(line.text, terms);
    return [{ ...line, excerpt, projectName: project.name, archived: project.archived, start: startMs / 1000 }];
  });
  return { hits, more: found.length > MAX_HITS, speakers: deps.index.speakers() };
}
