import { STAGES, type StageId } from '../../../shared/contracts';

/** A parte do `ipcMain` que os módulos usam. Nos testes, um registro falso. */
export interface IpcRegistry {
  handle(channel: string, listener: (event: unknown, ...args: unknown[]) => unknown): void;
}

/** A parte do `webContents` que a lista de janelas usa. */
export interface AppContents {
  isDestroyed(): boolean;
  send(channel: string, payload: unknown): void;
  once(event: 'destroyed', listener: () => void): unknown;
}

/**
 * As janelas do app, as únicas que chamam os canais e recebem os avisos. É uma lista de permitidas:
 * janela nova, como a oculta que decodifica arquivo de fora, começa sem acesso (ADR-0046).
 */
export class AppWindows {
  private readonly allowed = new Set<AppContents>();

  add(contents: AppContents): void {
    this.allowed.add(contents);
    contents.once('destroyed', () => this.allowed.delete(contents));
  }

  /** O registro que os módulos usam: recusa chamada de quem não está na lista. */
  guard(ipc: IpcRegistry): IpcRegistry {
    return {
      handle: (channel, listener) =>
        ipc.handle(channel, (event, ...args) => {
          if (!this.allowed.has((event as { sender: AppContents }).sender)) throw new Error('Chamada recusada.');
          return listener(event, ...args);
        }),
    };
  }

  send(channel: string, payload: unknown): void {
    for (const contents of this.allowed) if (!contents.isDestroyed()) contents.send(channel, payload);
  }
}

export const appWindows = new AppWindows();

/** Argumento vindo do renderer: confere o tipo em vez de confiar no contrato. */
export function expectString(value: unknown, name: string): string {
  if (typeof value !== 'string') throw new TypeError(`${name} precisa ser texto.`);
  return value;
}

export function toStage(value: unknown): StageId {
  const stage = STAGES.find((s) => s.id === value);
  if (!stage) throw new TypeError(`Etapa desconhecida: ${String(value)}`);
  return stage.id;
}
