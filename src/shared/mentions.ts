/** O termo inteiro, sem diferenciar maiúscula nem acento: "Mongo" não acusa "Mongolia". */
export function mentions(haystack: string, term: string): boolean {
  const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const escaped = plain(term).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, 'u').test(plain(haystack));
}
