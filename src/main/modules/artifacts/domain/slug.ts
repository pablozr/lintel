/** Sem acento, minúsculo, com hífens: para nome de arquivo. */
export function slug(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** O slug de um título, cortado numa palavra para o caminho não estourar no Windows. */
export function fileSlug(title: string, max = 60): string {
  const full = slug(title);
  if (full.length <= max) return full;
  const cut = full.slice(0, max + 1);
  const end = cut.lastIndexOf('-');
  return end > 0 ? cut.slice(0, end) : full.slice(0, max);
}
