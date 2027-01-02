import { draftsChannels, type LineDraft } from '../../../shared/contracts';
import { MAX_LINE_LENGTH } from '../../../shared/replace-words';
import { expectString, type IpcRegistry } from '../../platform/ipc';
import { assertMeetingId } from './domain/meeting';
import type { DraftDeps } from './ports/drafts';
import { dropDraft } from './usecases/drop-draft';
import { keepDraft } from './usecases/keep-draft';
import { listDrafts } from './usecases/list-drafts';

/** O id vira nome de arquivo. */
const ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

/** Os erros daqui vão para o log: nunca com o texto digitado. */
export function registerDraftsIpc(ipc: IpcRegistry, deps: DraftDeps): void {
  ipc.handle(draftsChannels.list, () => listDrafts(deps));
  ipc.handle(draftsChannels.keep, (_e, draft) => keepDraft(deps, toDraft(draft)));
  ipc.handle(draftsChannels.drop, (_e, id) => dropDraft(deps, toId(id)));
}

function toId(value: unknown): string {
  if (typeof value !== 'string' || !ID.test(value)) throw new TypeError('Rascunho inválido.');
  return value;
}

function toDraft(value: unknown): LineDraft {
  const { id, projectId, meetingId, from, text, speaker } = (value ?? {}) as Record<string, unknown>;
  const { start, end, text: fromText, speaker: fromSpeaker } = (from ?? {}) as Record<string, unknown>;
  if (!Number.isFinite(start) || !Number.isFinite(end)) throw new TypeError('Rascunho sem o tempo da fala.');
  const meeting = expectString(meetingId, 'meetingId');
  assertMeetingId(meeting);
  const typed = expectString(text, 'texto');
  const original = expectString(fromText, 'texto da fala');
  // Uma fala transcrita pode passar do limite de correção, e encurtá-la também é digitar.
  if (Math.max(typed.length, original.length) > 10 * MAX_LINE_LENGTH) throw new TypeError('Rascunho longo demais.');
  return {
    id: toId(id),
    projectId: expectString(projectId, 'projectId'),
    meetingId: meeting,
    from: {
      start: start as number,
      end: end as number,
      text: original,
      speaker: expectString(fromSpeaker, 'falante da fala') as LineDraft['speaker'],
    },
    text: typed,
    speaker: expectString(speaker, 'falante') as LineDraft['speaker'],
  };
}
