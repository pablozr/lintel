import { miniChannels, type MiniCommand, type MiniState } from '../../shared/contracts';
import { expectString, type IpcRegistry } from '../platform/ipc';

/** O que o repasse precisa das duas janelas. Nos testes, um falso. */
export interface MiniHost {
  isMain(event: unknown): boolean;
  isMini(event: unknown): boolean;
  open(): void;
  close(): void;
  showMain(): void;
  toMain(channel: string, payload: unknown): void;
  toMini(channel: string, payload: unknown): void;
}

/** Estado só vem da janela principal; comandos só vêm da mini. */
export function registerMiniIpc(ipc: IpcRegistry, host: MiniHost): void {
  let last: MiniState | null | undefined;
  const fromMain = (event: unknown) => {
    if (!host.isMain(event)) throw new Error('Só a janela principal pode fazer isso.');
  };
  const fromMini = (event: unknown) => {
    if (!host.isMini(event)) throw new Error('Só a mini janela pode fazer isso.');
  };

  ipc.handle(miniChannels.open, (event) => {
    fromMain(event);
    last = undefined;
    host.open();
  });
  ipc.handle(miniChannels.state, (event, state) => {
    fromMain(event);
    last = toState(state);
    host.toMini(miniChannels.state, last);
  });
  ipc.handle(miniChannels.current, (event) => {
    fromMini(event);
    return last;
  });
  ipc.handle(miniChannels.command, (event, input) => {
    fromMini(event);
    const command = toCommand(input);
    if (command.type === 'mostrar') host.showMain();
    else host.toMain(miniChannels.command, command);
  });
  ipc.handle(miniChannels.close, (event) => {
    fromMini(event);
    host.close();
  });
}

function toState(value: unknown): MiniState | null {
  if (value === null) return null;
  const state = (value ?? {}) as Record<string, unknown>;
  const number = (key: string) => {
    const n = state[key];
    if (typeof n !== 'number' || !Number.isFinite(n)) throw new TypeError(`${key} precisa ser número.`);
    return n;
  };
  return {
    elapsed: number('elapsed'),
    mic: number('mic'),
    sistema: number('sistema'),
    notes: number('notes'),
    stopping: state['stopping'] === true,
    project: expectString(state['project'], 'projeto'),
    error: state['error'] == null ? null : expectString(state['error'], 'erro'),
  };
}

function toCommand(value: unknown): MiniCommand {
  const { type, text } = (value ?? {}) as Record<string, unknown>;
  if (type === 'parar' || type === 'mostrar') return { type };
  if (type === 'nota') return { type, text: expectString(text, 'nota') };
  throw new TypeError(`Comando desconhecido: ${String(type)}`);
}
