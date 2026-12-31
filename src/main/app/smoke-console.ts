import type { App, WebContents } from 'electron';

/** Um erro que o passo provoca de propósito. Vale só no passo dele, e a mensagem tem de casar. */
export interface ExpectedError {
  step: string;
  message: RegExp;
  reason: string;
}

export const EXPECTED: ExpectedError[] = [
  // A sonda hostil do importar-audio tenta a rede de dentro da janela que decodifica; a CSP recusa e registra.
  ...[
    /^Connecting to '(http:\/\/127\.0\.0\.1:\d+\/fetch|app:\/\/renderer\/index\.html|ws:\/\/127\.0\.0\.1:\d+\/socket)' violates the following Content Security Policy directive: .*preload-hostil\.js:\d+\)$/,
    /^Fetch API cannot load (http:\/\/127\.0\.0\.1:\d+\/fetch|app:\/\/renderer\/index\.html)\. Refused to connect .*preload-hostil\.js:\d+\)$/,
  ].map((message) => ({ step: 'importar-audio', message, reason: 'a CSP barra a sonda, como o passo confere' })),
  // Defeito do app, ainda sem conserto: nas telas com diagrama, um ResizeObserver muda o tamanho do que observa
  // (provável: o `reserve()` de diagram-view.ts) e o Angular registra o aviso do navegador como erro.
  ...['arquitetura', 'codigo-existente', 'diagrama', 'vistas'].map((step) => ({
    step,
    message: /^ERROR Error: ResizeObserver loop completed with undelivered notifications\. \(app:\/\/renderer\/[\w-]+\.js:\d+\)$/,
    reason: 'defeito conhecido do diagrama',
  })),
];

const crashing = new WeakSet<WebContents>();

/** Derruba o processo da tela de propósito. Só esta queda é perdoada: outra, antes ou depois, reprova o passo. */
export function crashOnPurpose(contents: WebContents): void {
  crashing.add(contents);
  contents.forcefullyCrashRenderer();
}

/**
 * Junta os erros do console de todas as janelas, as já abertas e as que vierem (mini, PDF, a que
 * decodifica): erro não tratado e `console.error` chegam com o nível `error`. Avisos não contam.
 * A queda do processo da tela também entra: ela não passa pelo console.
 */
export function watchConsole(
  app: Pick<App, 'on'>,
  opened: WebContents[],
  step: string,
  expected: ExpectedError[] = EXPECTED,
): string[] {
  const errors: string[] = [];
  const add = (text: string) => {
    if (expected.some((e) => e.step === step && e.message.test(text))) return;
    errors.push(text);
    // Na hora, pelo stderr: se o passo travar, o relatório não sai.
    process.stderr.write(`smoke ${step}: erro na tela: ${text}\n`);
  };
  const watch = (contents: WebContents) => {
    contents.on('console-message', ({ level, message, sourceId, lineNumber }) => {
      if (level === 'error') add(`${message} (${sourceId}:${lineNumber})`);
    });
    contents.on('preload-error', (_event, path, error) => add(`preload ${path}: ${error.message}`));
    contents.on('render-process-gone', (_event, { reason, exitCode }) => {
      if (crashing.delete(contents) || reason === 'clean-exit') return;
      add(`o processo da tela caiu (${reason}, código ${exitCode}): ${contents.getURL()}`);
    });
  };
  opened.forEach(watch);
  app.on('web-contents-created', (_event, contents) => watch(contents));
  return errors;
}
