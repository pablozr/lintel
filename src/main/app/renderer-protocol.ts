import { net, protocol } from 'electron';
import { join, normalize, relative, isAbsolute } from 'node:path';
import { pathToFileURL } from 'node:url';
import { MEETING_AUDIO_SCHEME } from '../../shared/contracts';

export const rendererScheme = 'app';
export const rendererOrigin = `${rendererScheme}://renderer`;

/** A página em branco da janela que decodifica: só o preload dela faz alguma coisa (ADR-0046). */
export const DECODER_PATH = '/decodificar';

/** Chamar antes do `app.whenReady()`, uma vez só: cada chamada troca a lista da anterior. */
export function registerSchemes(): void {
  protocol.registerSchemesAsPrivileged([
    { scheme: rendererScheme, privileges: { standard: true, secure: true, supportFetchAPI: true } },
    // `stream`: o `<audio>` só pula para um ponto se o esquema entrega respostas parciais.
    { scheme: MEETING_AUDIO_SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } },
  ]);
}

/**
 * Serve o build do Angular por `app://renderer/` em vez de `file://`, para a CSP
 * e a origem funcionarem como numa página web. Recusa caminhos fora da pasta.
 */
export function serveRenderer(rendererDir: string): void {
  protocol.handle(rendererScheme, (request) => {
    const { pathname } = new URL(request.url);
    if (pathname === DECODER_PATH) {
      return new Response('<!doctype html><title>Lintel</title>', { headers: { 'content-type': 'text/html' } });
    }
    const wanted = normalize(join(rendererDir, decodeURIComponent(pathname)));
    const rel = relative(rendererDir, wanted);
    if (rel.startsWith('..') || isAbsolute(rel)) {
      return new Response('Not found', { status: 404 });
    }
    const file = !rel.includes('.') ? join(rendererDir, 'index.html') : wanted;
    return net.fetch(pathToFileURL(file).toString());
  });
}
