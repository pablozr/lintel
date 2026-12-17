import { cpSync, existsSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import type { SkillInfo } from '../../../../shared/contracts';
import type { Skill, SkillCatalog } from '../ports';

/** As skills em `skills/<nome>/SKILL.md` (ADR-0007), lidas a cada pedido para pegar edições. */
export class SkillFiles implements SkillCatalog {
  constructor(private readonly root: string) {}

  list(): SkillInfo[] {
    if (!existsSync(this.root)) return [];
    return readdirSync(this.root, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => this.get(entry.name))
      .filter((skill): skill is Skill => skill !== null)
      .map(({ name, description }) => ({ name, description }));
  }

  get(name: string): Skill | null {
    if (!/^[a-z0-9-]+$/.test(name)) return null;
    const dir = join(this.root, name);
    const file = join(dir, 'SKILL.md');
    if (!existsSync(file)) return null;
    return parseSkill(readFileSync(file, 'utf8'), dir);
  }
}

/** Lê o frontmatter (`name`, `description`) e as instruções de um SKILL.md. */
export function parseSkill(content: string, dir: string): Skill | null {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match?.[1]) return null;
  let meta: unknown;
  try {
    meta = parse(match[1]);
  } catch {
    return null;
  }
  const { name, description } = (meta ?? {}) as Record<string, unknown>;
  if (typeof name !== 'string' || typeof description !== 'string') return null;
  return { name, description, dir, instructions: (match[2] ?? '').trim() };
}

/** Copia a skill para onde o provedor lê skills nativas, trocando a cópia antiga. */
export function installSkill(skill: Skill, projectDir: string, skillsFolder: string): void {
  const target = join(projectDir, skillsFolder, skill.name);
  rmSync(target, { recursive: true, force: true });
  cpSync(skill.dir, target, { recursive: true });
}

/** Diz ao provedor onde ele pode escrever. O escopo vale de qualquer jeito (ADR-0020); isto evita a tentativa. */
export function scopeNote(scope: readonly string[]): string {
  return `Nesta etapa você só pode escrever em: ${scope.join(', ')} (caminhos relativos à pasta do projeto).`;
}

/** Para provedores sem skill nativa: as instruções vão no começo da primeira mensagem. */
export function promptWithSkill(skill: Skill, scope: readonly string[], prompt: string): string {
  return [
    `Siga estas instruções (skill "${skill.name}"):`,
    skill.instructions,
    '---',
    scopeNote(scope),
    `Pedido:\n${prompt}`,
  ].join('\n\n');
}
