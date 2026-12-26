import path from 'node:path';

export function cacheExterno(raiz: string, cache: string, caminhos = path): boolean {
  const relativo = caminhos.relative(raiz, cache);
  // Em outra unidade do Windows, relative devolve o caminho absoluto.
  return caminhos.isAbsolute(relativo) || relativo === '..' || relativo.startsWith('..' + caminhos.sep);
}
