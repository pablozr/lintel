const LOCKED = new Set(['EPERM', 'EACCES', 'EBUSY']);

/** Insiste enquanto outro programa segura o arquivo. Falso se ele seguiu preso depois de `attempts` tentativas. */
export async function unlocked(action: () => Promise<void>, attempts = 5): Promise<boolean> {
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      await action();
      return true;
    } catch (error) {
      if (!LOCKED.has((error as NodeJS.ErrnoException).code ?? '')) throw error;
      await new Promise((done) => setTimeout(done, attempt * 20));
    }
  }
  return false;
}
