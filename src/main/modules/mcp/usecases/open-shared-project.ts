import { Redactor } from '../../workflow';
import { AccessError, NOT_SHARED, UNREADABLE, type Mask } from '../domain/result';
import type { AccessSession, ProjectContent } from '../ports';

export interface SharedProject {
  id: string;
  name: string;
  archived: boolean;
  content: ProjectContent;
  /** Troca os dados pessoais por marcadores, se o projeto os oculta (ADR-0033). Nada é gravado. */
  mask: Mask;
}

/** A única porta para um projeto: confere a liberação a cada chamada antes de tocar na pasta. */
export async function openSharedProject(session: AccessSession, id: string): Promise<SharedProject> {
  if (!session.shared().includes(id)) throw new AccessError(NOT_SHARED);
  const dir = session.projectDir(id);
  if (dir === null) throw new AccessError(NOT_SHARED);
  const content = session.content(dir);
  const meta = await content.meta();
  // Sem o projeto.yaml não dá para saber se ele oculta dados: nada sai.
  if (!meta || meta.id !== id) throw new AccessError(UNREADABLE);
  const redactor = meta.hiddenNames ? new Redactor(meta.hiddenNames, session.markers(id)) : null;
  const mask: Mask = redactor ? (text) => redactor.mask(text) : (text) => text;
  return { id, name: mask(meta.name), archived: meta.archived, content, mask };
}
