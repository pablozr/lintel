/** A mini janela de gravação: só mostra o estado e manda comandos; a captura fica na janela principal. */
export const miniChannels = {
  open: 'mini:open',
  close: 'mini:close',
  state: 'mini:state',
  current: 'mini:current',
  command: 'mini:command',
  visibility: 'mini:visibility',
} as const;

export interface MiniState {
  /** Segundos gravados. */
  elapsed: number;
  /** Picos lineares, como no `Recorder`. */
  mic: number;
  sistema: number;
  stopping: boolean;
  project: string;
  /** Quantas notas a gravação tem: a mini confirma por aqui que a dela entrou. */
  notes: number;
  /** O que falhou na gravação, como o disco cheio. */
  error: string | null;
}

export type MiniCommand = { type: 'nota'; text: string } | { type: 'parar' } | { type: 'mostrar' };

export interface MiniApi {
  /** Só a janela principal. */
  open(): Promise<void>;
  publish(state: MiniState | null): Promise<void>;
  onCommand(listener: (command: MiniCommand) => void): () => void;
  onVisibility(listener: (open: boolean) => void): () => void;
  /** Só a mini. `current` devolve `undefined` se nada chegou ainda e `null` se a gravação acabou. */
  current(): Promise<MiniState | null | undefined>;
  onState(listener: (state: MiniState | null) => void): () => void;
  command(command: MiniCommand): Promise<void>;
  close(): Promise<void>;
}
