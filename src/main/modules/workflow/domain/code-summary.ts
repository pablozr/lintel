import type { Exclusion, ExclusionReason, FilteredCode } from './code-filter';

/** O que a pessoa lê sobre cada motivo de um arquivo ficar fora. */
const LABELS: Record<ExclusionReason, string> = {
  segredo: 'segredo pelo nome',
  'conteudo-secreto': 'chave ou token no conteúdo',
  instrucao: 'instrução ou configuração de agente',
  nome: 'nome que não dá para copiar com segurança',
  link: 'link',
  submodulo: 'submódulo',
  binario: 'binário',
  gerado: 'dependência ou gerado',
  grande: 'grande demais',
  ausente: 'não está na pasta',
  preso: 'preso por outro programa ou sem permissão de leitura',
  limite: 'passou do teto',
};

/** Os motivos de segurança: estes são listados por nome. */
export const SECURITY_REASONS: readonly ExclusionReason[] = ['segredo', 'conteudo-secreto', 'link', 'submodulo', 'instrucao', 'nome'];

export interface ExclusionGroup {
  reason: ExclusionReason;
  label: string;
  security: boolean;
  paths: string[];
}

export function groupExclusions(excluded: readonly Exclusion[]): ExclusionGroup[] {
  return (Object.keys(LABELS) as ExclusionReason[]).flatMap((reason) => {
    const paths = excluded.filter((e) => e.reason === reason).map((e) => e.path);
    return paths.length ? [{ reason, label: LABELS[reason], security: SECURITY_REASONS.includes(reason), paths }] : [];
  });
}

/** O aviso no chat de cada execução: nada é cortado em silêncio. */
export function summarizeCode({ files, excluded }: FilteredCode): string {
  const lines = [`Cópia do repositório: ${files.length} ${files.length === 1 ? 'arquivo' : 'arquivos'} para o agente.`];
  const groups = groupExclusions(excluded);
  if (groups.length) lines.push(`Ficaram fora: ${groups.map((g) => `${g.paths.length} (${g.label})`).join(', ')}.`);
  for (const group of groups.filter((g) => g.security)) lines.push(`${group.label}: ${group.paths.join(', ')}`);
  const cut = groups.find((g) => g.reason === 'limite');
  if (cut) lines.push(`Passaram do teto: ${cut.paths.join(', ')}`);
  return lines.join('\n');
}
