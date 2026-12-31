import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

const root = resolve(__dirname, '..', '..');
const dataset = join(root, 'evals', 'dataset');
const reserva = join(root, 'evals', 'reserva');

/** Os nomes dos participantes de todos os casos, tirados do `meta.yaml` de cada um. */
function participantNames(dataset: string): string[] {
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

function mentions(text: string, name: string): boolean {
  const literal = name.normalize('NFC').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const boundary = '[\\p{L}\\p{M}\\p{N}_]';
  return new RegExp(`(?<!${boundary})${literal}(?!${boundary})`, 'iu').test(text.normalize('NFC'));
}

// Uma skill que cita gente do dataset aprende o caso, não a tarefa (docs/evals/README.md, "Sem overfitting").
describe('vazamento do dataset', () => {
  const files = [...skillFiles(join(root, 'src', 'main', 'modules', 'workflow', 'skills')), ...['juiz', 'juiz-estresse'].map((name) => join(root, 'evals', name, 'SKILL.md'))];
  const leaks = (names: string[]) =>
    files.flatMap((file) => {
      const text = readFileSync(file, 'utf8');
      return names.filter((name) => mentions(text, name)).map((name) => ({ name, file }));
    });

  it('busca nomes literais com fronteiras Unicode', () => {
    expect(mentions('Olá, Érica (A.)!', 'Érica (A.)')).toBe(true);
    expect(mentions('Érica (AB)', 'Érica (A.)')).toBe(false);
    expect(mentions('PréÁlvaro ÁLVAROé', 'Álvaro')).toBe(false);
    expect(mentions('ÍRIS', 'Íris')).toBe(true);
  });

  it('nenhuma skill do app nem as dos juízes citam um participante dos casos', () => {
    const names = participantNames(dataset);
    expect(files.length).toBeGreaterThan(1);
    expect(names.length).toBeGreaterThan(0);
    expect(leaks(names).map(({ name, file }) => `${name} em ${file}`)).toEqual([]);
  });

  // A falha mostra só o arquivo: o nome é da reserva lacrada.
  it('nem um participante da reserva', () => {
    const names = participantNames(reserva);
    expect(names.length).toBeGreaterThan(0);
    expect(leaks(names).map(({ file }) => file)).toEqual([]);
  });
});
