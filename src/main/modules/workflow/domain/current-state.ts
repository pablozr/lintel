import { parseDiagram } from '../../../../shared/diagram';
import { CURRENT_STATE_FILES } from '../../../../shared/current-state';
import type { ProviderId } from '../../../../shared/contracts';

/**
 * Confere, sem IA, o estado atual que o agente escreveu (ADR-0049): o diagrama é válido e cada caixa
 * cita, na seção `## <id>` do resumo, arquivos que existem na cópia do repositório.
 */
export function checkCurrentState(diagram: string | null, summary: string | null, files: readonly string[]): string[] {
  const { diagram: path, summary: summaryPath } = CURRENT_STATE_FILES;
  const problems: string[] = [];
  if (diagram === null) problems.push(`Falta o arquivo ${path}.`);
  if (summary === null) problems.push(`Falta o arquivo ${summaryPath}.`);
  if (diagram === null) return problems;

  const parsed = parseDiagram(diagram);
  problems.push(...parsed.errors.map((e) => `${path}${e.line ? `, linha ${e.line}` : ''}: ${e.message}`));
  if (!parsed.diagram.nodes.length) problems.push(`${path} não tem nenhuma caixa.`);
  if (summary === null) return problems;

  const cited = citations(summary);
  const known = new Set(files);
  for (const { id } of parsed.diagram.nodes) {
    const list = cited.get(id) ?? [];
    if (!list.length) problems.push(`${summaryPath}: a caixa ${id} não cita nenhum arquivo. Crie "## ${id}" com os arquivos em uma lista.`);
    for (const file of list)
      if (!known.has(file)) problems.push(`${summaryPath}: a caixa ${id} cita ${file}, que não está na cópia do repositório.`);
  }
  return problems;
}

/** Os arquivos entre crases nas listas de cada seção `## <id>`. */
function citations(summary: string): Map<string, string[]> {
  const cited = new Map<string, string[]>();
  let id: string | null = null;
  for (const line of summary.split(/\r?\n/)) {
    const heading = /^##\s+([A-Za-z][A-Za-z0-9_]*)(\s|$)/.exec(line);
    if (heading) id = heading[1]!;
    else if (line.startsWith('#')) id = null;
    else if (id && /^\s*[-*]\s/.test(line)) {
      const found = [...line.matchAll(/`([^`]+)`/g)].map((m) => m[1]!.replace(/^codigo\//, ''));
      cited.set(id, [...(cited.get(id) ?? []), ...found]);
    }
  }
  return cited;
}

/**
 * Só vai código para o provedor que garante as duas coisas: ler apenas a pasta da cópia e não tratar
 * arquivo dela como instrução. O sandbox do Codex restringe a escrita, não a leitura.
 */
export function codeBlockReason(provider: ProviderId): string | null {
  if (provider !== 'codex') return null;
  return 'O Codex não pode ler um repositório pelo Lintel: o sandbox dele lê o disco inteiro, e não dá para garantir que só a cópia filtrada seja lida. Use o Claude ou o OpenCode.';
}

/**
 * Um nome oculto que sobrou grudado a outras letras (`anaSouzaId`), onde o marcador por palavra não
 * chega. Só nomes compostos: um nome simples apareceria dentro de palavras comuns.
 */
export function nameResidue(text: string, names: readonly string[]): boolean {
  const compact = (value: string) => value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[\s._-]+/g, '');
  const haystack = compact(text);
  return names.some((name) => /\s/.test(name.trim()) && haystack.includes(compact(name)));
}
