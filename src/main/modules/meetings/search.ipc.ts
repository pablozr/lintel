import { searchChannels, type SearchInput } from '../../../shared/contracts';
import { expectString, type IpcRegistry } from '../../platform/ipc';
import type { SearchDeps } from './ports/search';
import { searchMeetings } from './usecases/search-meetings';

const MAX_TEXT = 500;

export function registerSearchIpc(ipc: IpcRegistry, deps: SearchDeps): void {
  ipc.handle(searchChannels.meetings, (_e, input) => searchMeetings(deps, toSearchInput(input)));
}

function toSearchInput(input: unknown): SearchInput {
  const { text, speaker, from, to } = (input ?? {}) as Record<string, unknown>;
  const optional = (value: unknown, field: string) => (value === null ? null : expectString(value, field));
  if (typeof text !== 'string' || text.length > MAX_TEXT) throw new TypeError('Busca inválida.');
  return { text, speaker: optional(speaker, 'falante'), from: optional(from, 'começo do período'), to: optional(to, 'fim do período') };
}
