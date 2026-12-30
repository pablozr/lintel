/** A última gravação pedida em cada projeto. */
const turns = new Map<string, Promise<unknown>>();

/**
 * Uma gravação com commit por vez em cada projeto: duas juntas leriam o mesmo arquivo, e a segunda
 * apagaria a primeira, ou disputariam o índice do git. A tarefa não pode pedir outra vez: esperaria por si.
 */
export function inTurn<T>(projectId: string, task: () => Promise<T>): Promise<T> {
  const turn = (turns.get(projectId) ?? Promise.resolve()).then(task);
  // A falha vai para quem pediu, e não para o pedido seguinte.
  turns.set(projectId, turn.catch(() => undefined));
  return turn;
}
