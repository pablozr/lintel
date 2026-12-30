/**
 * O comando que a pessoa cola no terminal para o Claude Code conhecer o servidor. O próprio Lintel roda o
 * script como Node, sem exigir Node instalado.
 *
 * Sem `--` de propósito: o PowerShell o engole ao chamar o `claude.ps1`, então a pasta de dados vai por
 * variável. Como o `--env` aceita vários valores, o `--scope` vem entre ele e o nome.
 */
export function claudeCommand({ executable, script, userData }: { executable: string; script: string; userData: string }): string {
  return `claude mcp add --env ELECTRON_RUN_AS_NODE=1 --env "LINTEL_USER_DATA=${userData}" --scope user lintel "${executable}" "${script}"`;
}
