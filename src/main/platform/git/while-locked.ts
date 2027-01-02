const TRIES = 10;
const WAIT_MS = 200;

/**
 * Repete o trabalho enquanto outro programa segura o `index.lock`, por uns 2 s. O lock é de quem o
 * criou: apagá-lo poderia estragar o stage no meio de uma gravação.
 */
export async function whileLocked(work: () => Promise<void>): Promise<void> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await work();
    } catch (error) {
      // O caminho do arquivo aparece igual em qualquer idioma do git.
      if (attempt === TRIES || !(error instanceof Error && error.message.includes('index.lock'))) throw error;
      await new Promise((resolve) => setTimeout(resolve, WAIT_MS));
    }
  }
}
