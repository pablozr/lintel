import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

const root = resolve(__dirname, '..', '..');
const dataset = join(root, 'evals', 'dataset');

/** Os nomes dos participantes de todos os casos, tirados do `meta.yaml` de cada um. */
function participantNames(): string[] {
  if (!existsSync(dataset)) return [];
  return readdirSync(dataset, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && existsSync(join(dataset, entry.name, 'meta.yaml')))
    .flatMap((entry) => {
      const meta = parse(readFileSync(join(dataset, entry.name, 'meta.yaml'), 'utf8')) as { participantes?: { nome?: string }[] };
      return (meta.participantes ?? []).flatMap((p) => (p.nome ? [p.nome] : []));
    });
}

function skillFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? skillFiles(join(dir, entry.name)) : entry.name === 'SKILL.md' ? [join(dir, entry.name)] : [],
  );
}

// Uma skill que cita gente do dataset aprende o caso, não a tarefa (docs/evals/README.md, "Sem overfitting").
describe('vazamento do dataset', () => {
  it('nenhuma skill do app nem a do juiz cita um participante dos casos', () => {
    const names = participantNames();
    expect(names.length).toBeGreaterThan(0);
    const files = [...skillFiles(join(root, 'src', 'main', 'modules', 'workflow', 'skills')), join(root, 'evals', 'juiz', 'SKILL.md')];
    const leaks = files.flatMap((file) => {
      const text = readFileSync(file, 'utf8');
      return names.filter((name) => new RegExp(`\\b${name}\\b`, 'u').test(text)).map((name) => `${name} em ${file}`);
    });
    expect(leaks).toEqual([]);
  });
});
