/**
 * O comando que a pessoa cola no terminal para o Claude Code conhecer o servidor. O próprio Lintel roda o
 * script como Node, sem exigir Node instalado.
 *
 * Sem `--` de propósito: o PowerShell o engole ao chamar o `claude.ps1`, então a pasta de dados vai por
 * variável. Como o `--env` aceita vários valores, o `--scope` vem entre ele e o nome.
 *
 * Aspas duplas valem no PowerShell e no cmd. Só um caminho com `$` ou crase, que o PowerShell trocaria, ou
 * com aspas duplas tipográficas, que ele lê como fim do texto, vai entre aspas simples (só no PowerShell).
 */
export function claudeCommand({ executable, script, userData }: { executable: string; script: string; userData: string }): string {
  return `claude mcp add --env ELECTRON_RUN_AS_NODE=1 --env ${quote(`LINTEL_USER_DATA=${userData}`)} --scope user lintel ${quote(executable)} ${quote(script)}`;
}

// O PowerShell trata ‘ ’ ‚ ‛ como aspas simples: dentro delas, cada uma é dobrada.
const quote = (text: string) => (/[$`“”„]/.test(text) ? `'${text.replace(/['‘’‚‛]/g, '$&$&')}'` : `"${text}"`);
