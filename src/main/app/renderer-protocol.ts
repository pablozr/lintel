import { net, protocol } from 'electron';
import { join, normalize, relative, isAbsolute } from 'node:path';
import { pathToFileURL } from 'node:url';

export const rendererScheme = 'app';
export const rendererOrigin = `${rendererScheme}://renderer`;

/** Chamar antes do `app.whenReady()`. */
export function registerRendererScheme(): void {
  protocol.registerSchemesAsPrivileged([
    { scheme: rendererScheme, privileges: { standard: true, secure: true, supportFetchAPI: true } },
  ]);
}

/**
 * Serve o build do Angular por `app://renderer/` em vez de `file://`, para a CSP
 * e a origem funcionarem como numa página web. Recusa caminhos fora da pasta.
 */
export function serveRenderer(rendererDir: string): void {
  protocol.handle(rendererScheme, (request) => {
    const { pathname } = new URL(request.url);
    const wanted = normalize(join(rendererDir, decodeURIComponent(pathname)));
    const rel = relative(rendererDir, wanted);
    if (rel.startsWith('..') || isAbsolute(rel)) {
      return new Response('Not found', { status: 404 });
    }
    const file = rel === '' || !rel.includes('.') ? join(rendererDir, 'index.html') : wanted;
    return net.fetch(pathToFileURL(file).toString());
  });
}
