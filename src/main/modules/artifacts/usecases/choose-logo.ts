import { logoDataUri, MAX_LOGO_BYTES } from '../domain/document-template';
import type { ArtifactsDeps } from '../ports';

export async function chooseLogo(deps: ArtifactsDeps): Promise<string | null> {
  const bytes = await deps.images.choose(MAX_LOGO_BYTES);
  return bytes && logoDataUri(bytes);
}
