import type { ConstitutionRule } from '../../../../shared/contracts';

/**
 * A constituição do projeto: restrições que valem para todas as decisões (fase 5). É um `.md` que
 * a pessoa escreve pelo app ou à mão, com uma regra por item de lista:
 *
 *   - **C-01:** O banco de dados é PostgreSQL. (proíbe: MySQL, MongoDB)
 */
export const CONSTITUTION_FILE = 'projeto/constituicao.md';

const ITEM = /^\s*[-*]\s+(?:\*\*(C-\d{2,})[:.]?\*\*[:.]?\s*|(C-\d{2,})[:.]?\s+)?(.+)$/;
const FORBIDS = /\s*\(pro[ií]be:\s*([^)]*)\)\s*$/i;

export function readConstitution(source: string | null): ConstitutionRule[] {
  const rules = (source ?? '').split(/\r\n|\r|\n/).flatMap((line): ConstitutionRule[] => {
    const match = ITEM.exec(line);
    const text = match?.[3];
    if (!text) return [];
    const forbids = FORBIDS.exec(text)?.[1]?.split(',').map((t) => t.trim()).filter(Boolean) ?? [];
    return [{ id: match[1] ?? match[2] ?? '', text: text.replace(FORBIDS, '').trim(), forbids }];
  });
  return numberRules(rules);
}

/** Limpa as regras e numera as novas, sem reusar o número de outra. */
export function numberRules(rules: readonly ConstitutionRule[]): ConstitutionRule[] {
  const used = new Set<string>();
  const kept = rules
    .map((rule) => ({
      id: rule.id.trim(),
      text: rule.text.replace(/\s+/g, ' ').trim(),
      forbids: [...new Set(rule.forbids.map((t) => t.replace(/[(),\s]+/g, ' ').trim()).filter(Boolean))],
    }))
    .filter((rule) => rule.text)
    .map((rule) => {
      const id = /^C-\d{2,}$/.test(rule.id) && !used.has(rule.id) ? rule.id : '';
      if (id) used.add(id);
      return { ...rule, id };
    });
  let last = Math.max(0, ...[...used].map((id) => Number(id.slice(2))));
  return kept.map((rule) => (rule.id ? rule : { ...rule, id: `C-${String(++last).padStart(2, '0')}` }));
}

export function constitutionMarkdown(rules: readonly ConstitutionRule[]): string {
  const items = rules.map((r) => `- **${r.id}:** ${r.text}${r.forbids.length ? ` (proíbe: ${r.forbids.join(', ')})` : ''}`);
  return [
    '# Constituição do projeto',
    '',
    'Regras que valem para todas as decisões. Uma decisão que fere uma delas não passa na checagem.',
    '',
    ...(items.length ? items : ['Nenhuma regra ainda.']),
    '',
  ].join('\n');
}
