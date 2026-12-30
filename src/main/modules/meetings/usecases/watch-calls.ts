import { observeCalls, parseMicrophoneUse, type CallState } from '../domain/call-detection';
import type { CallWatcherDeps } from '../ports/call-detection';

export const CALL_POLL_MS = 10_000;

export interface CallWatcher {
  /** Liga ou desliga. Ligar de novo recomeça do zero: o que já está em uso não avisa. */
  set(on: boolean): void;
}

interface Watch {
  abort: AbortController;
  state: CallState | null;
  timer?: ReturnType<typeof setTimeout>;
  warned: boolean;
}

/** Consulta o uso do microfone de tempos em tempos e avisa quando uma chamada começa. Nunca grava. */
export function watchCalls(deps: CallWatcherDeps): CallWatcher {
  let current: Watch | null = null;
  // A consulta em curso, mesmo a de uma vigia já desligada: a próxima espera por ela.
  let reading: Promise<void> = Promise.resolve();

  async function look(watch: Watch): Promise<void> {
    try {
      const output = await deps.microphone.read(watch.abort.signal);
      if (watch !== current) return;
      const uses = parseMicrophoneUse(output, deps.now());
      if (!uses) throw new Error('a consulta não trouxe a chave do microfone');
      const { state, started } = observeCalls(watch.state, uses, deps.now());
      watch.state = state;
      if (started && !deps.recording()) deps.notify('Lintel', 'Parece que você entrou numa reunião. Gravar?');
    } catch (error) {
      // Uma vez por vigia: uma política que bloqueia a chave não enche o log.
      if (watch !== current || watch.warned) return;
      watch.warned = true;
      console.warn('Detectar chamadas:', error instanceof Error ? error.message : error);
    }
  }

  async function tick(watch: Watch): Promise<void> {
    await reading;
    if (watch !== current) return;
    reading = look(watch);
    await reading;
    if (watch === current) watch.timer = setTimeout(() => void tick(watch), deps.intervalMs ?? CALL_POLL_MS);
  }

  return {
    set(on) {
      if (on === (current !== null)) return;
      if (current) {
        current.abort.abort();
        clearTimeout(current.timer);
        current = null;
        return;
      }
      current = { abort: new AbortController(), state: null, warned: false };
      void tick(current);
    },
  };
}
