import type { SkillInfo } from '../../../shared/contracts';

/**
 * `/pendencias` no começo da mensagem roda aquela skill desta vez, como os comandos rápidos do
 * Granola. Sem texto depois do comando, o pedido é só rodar a skill.
 */
export function slashCommand(text: string, current: string, skills: readonly SkillInfo[]): { skill: string; text: string } {
  const match = /^\/([a-z0-9-]+)(?:\s+([\s\S]*))?$/.exec(text.trim());
  if (!match?.[1] || !skills.some((s) => s.name === match[1])) return { skill: current, text };
  return { skill: match[1], text: match[2]?.trim() || `Rode a skill ${match[1]}.` };
}
