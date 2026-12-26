import { STAGES, type StageId } from '../../../shared/contracts';

/** A parte do `ipcMain` que os módulos usam. Nos testes, um registro falso. */
export interface IpcRegistry {
  handle(channel: string, listener: (event: unknown, ...args: unknown[]) => unknown): void;
}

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
