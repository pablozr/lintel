/** O começo do texto do Node, do git e do SQLite, e a frase que aparece no lugar. Saída de hook ou de agente não conta. */
const PHRASES: readonly (readonly [RegExp, string])[] = [
  [
    /^ENOSPC: |^(fatal|error): .*(No space left on device|Out of diskspace)|^database or disk is full/m,
    'O disco está cheio. Libere espaço e tente de novo.',
  ],
  [
    // As duas últimas: a configuração presa, e as referências num repositório reftable.
    /^(fatal|error): (.*\.lock': File exists|could not lock config file .*: File exists|(.*: )?cannot lock references)/m,
    'O git deste projeto está ocupado. Feche o que estiver usando o repositório e tente de novo. Se nada estiver, um git interrompido pode ter deixado para trás um arquivo .lock na pasta .git.',
  ],
  [
    // O `add` recusa até o arquivo que já está no histórico, se a pasta dele passou a ser ignorada.
    /^The following paths are ignored by one of your \.gitignore files:/m,
    'Este projeto manda o git ignorar o que você mudou, e por isso a mudança não entra no histórico. Para registrá-la, tire a regra do .gitignore.',
  ],
  [
    // No fim da linha: `Permission denied (publickey)` é do servidor, e não do disco.
    /^(EBUSY|EPERM|EACCES): |^(fatal|error): .*: Permission denied\r?$|^error: insufficient permission for adding an object to repository database /m,
    'Outro programa está usando um arquivo, ou falta permissão para gravar nele. Feche o programa (pode ser o antivírus ou a sincronização da pasta) e tente de novo.',
  ],
];

/**
 * O texto de um erro para a tela. Falha do disco ou do git vira uma frase que diz o que fazer, e o
 * original vai para o log. Se a mensagem já embrulha a causa (`cause`), só o trecho dela é trocado.
 */
export function readableText(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  const seen = new Set<unknown>();
  for (let cause = error; cause instanceof Error && !seen.has(cause); cause = cause.cause) {
    // O texto é do hook: nem o que parece do git é trocado.
    if (cause instanceof HookRefusal) break;
    seen.add(cause);
    const raw = cause.message.trim();
    const inner = cause.cause;
    // Embrulhado: quem tem o texto cru, sem nada do app em volta, é a causa mais de dentro.
    if (inner instanceof Error && inner.message.trim() && raw.includes(inner.message.trim())) continue;
    const phrase = PHRASES.find(([pattern]) => pattern.test(raw))?.[1];
    const at = phrase ? message.indexOf(raw) : -1;
    if (!phrase || at < 0) continue;
    console.error(error);
    const rest = message.slice(at + raw.length).trim();
    return message.slice(0, at) + (rest.startsWith('.') ? phrase.slice(0, -1) + rest : [phrase, rest].filter(Boolean).join(' '));
  }
  return message;
}

/** O erro como a tela o recebe: o mesmo, se o texto dele já se lê. */
export function readable(error: unknown): unknown {
  if (!(error instanceof Error)) return error;
  const text = readableText(error);
  return text === error.message ? error : new Error(text, { cause: error });
}

/** O commit que um hook da pessoa recusou. O texto é do hook, mesmo quando as linhas parecem do git. */
export class HookRefusal extends Error {}

/** O texto que o próprio git escreveu: começa assim em alguma linha, ou veio do simple-git, que anota a `task`. */
const fromGit = (error: unknown) => error instanceof Error && !(error instanceof HookRefusal) && ('task' in error || /^(fatal|error): /m.test(error.message));

/** Por que o commit falhou, sem o texto cru do git: ele não ajuda a pessoa e pode mostrar caminhos dela. */
export function commitFailure(error: unknown): string {
  const why = readableText(error).trim();
  if (!fromGit(error) || why !== (error as Error).message.trim()) return why;
  console.error(error);
  return 'O git recusou o registro. Confira se o repositório e a configuração do git deste projeto estão em ordem.';
}

/** O arquivo já está no disco, e só o commit falhou: quem lê precisa saber que não perdeu o que fez. `next` diz como registrar. */
export function savedWithoutCommit(error: unknown, next: string): Error {
  return new Error(`A mudança foi salva, mas falta registrá-la no histórico do projeto (git). ${next} Motivo: ${commitFailure(error).replace(/\.$/, '')}.`, { cause: error });
}
