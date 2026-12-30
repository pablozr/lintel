import { describe, expect, it } from 'vitest';
import { stringify } from 'yaml';
import { adrIndexMarkdown, adrMarkdown, checkAdrs, prepareAdrTraces, readAdrs } from './adrs';
import { DEPENDENCY_CHECK_FILES, dependencyCheckFiles } from './dependency-rules';

const adr = (extra: object = {}) => ({
  numero: '0001',
  titulo: 'Isolar o domínio do banco',
  estado: 'aceita',
  data: '2026-12-30',
  decisoes: ['D-01'],
  contexto: 'Contexto.',
  decisao: 'Decisão.',
  alternativas: [{ opcao: 'Outra', porque: 'Cara.' }],
  consequencias: ['Fica simples.'],
  ...extra,
});
const rule = (extra: object = {}) => ({ origem: 'src/domain/', proibido: 'src/db/', motivo: 'O domínio não conhece o banco.', ...extra });
const read = (...adrs: object[]) => readAdrs(stringify({ modo: 'completo', adrs }));
const set = (...adrs: object[]) => {
  const result = read(...adrs);
  expect(result.errors).toEqual([]);
  return result.set!;
};
const config = (...adrs: object[]) =>
  JSON.parse(dependencyCheckFiles(set(...adrs).adrs).get(DEPENDENCY_CHECK_FILES.config)!) as {
    forbidden: { name: string; comment: string; severity: string; from: { path: string }; to: { path?: string | string[] } }[];
  };
const markdown = (value: object) => {
  const [parsed] = set(value).adrs;
  const [trace] = prepareAdrTraces([parsed!], null, new Map()).withQuotes(new Map());
  return adrMarkdown(parsed!, trace!, new Map());
};

describe('regras no adrs.yaml', () => {
  it('é opcional: sem o campo, vazio ou nulo, nada muda', () => {
    const before = markdown(adr());
    expect(markdown(adr({ regras: [] }))).toBe(before);
    expect(markdown(adr({ regras: null }))).toBe(before);
    expect(before).not.toContain('Regras de dependência');
    for (const value of [adr(), adr({ regras: [] }), adr({ regras: null })]) expect(dependencyCheckFiles(set(value).adrs).size).toBe(0);
    expect(adrIndexMarkdown(set(adr({ regras: [rule()] })).adrs)).toBe(adrIndexMarkdown(set(adr()).adrs));
  });

  it.each([
    ['origem', '', /falta origem/],
    ['origem', '   ', /falta origem/],
    ['origem', 'src/../x/', /"\.\."/],
    ['origem', '../x/', /"\.\."/],
    ['origem', '/etc/', /relativa/],
    ['origem', 'C:/x/', /relativa/],
    ['origem', 'C:\\x\\', /barra normal/],
    ['origem', 'src\\domain\\', /barra normal/],
    ['origem', './src/', /"\."/],
    ['origem', 'src//domain/', /vazio/],
    ['origem', 'src/domain', /termina em "\/"/],
    ['origem', 'pg', /termina em "\/"/],
    ['origem', 'src/a\nb/', /caractere/],
    ['origem', 'src/a`b/', /caractere/],
    ['origem', 'src/*/', /caractere/],
    ['origem', 'node_modules/pg/', /node_modules/],
    ['proibido', '', /falta proibido/],
    ['proibido', '/x/', /relativa/],
    ['proibido', '..', /"\.\."|pacote/],
    ['proibido', 'pg/lib/x.js', /pacote/],
    ['proibido', '(a|b)+', /pacote/],
    ['proibido', '@scope', /pacote/],
    ['motivo', '', /falta motivo/],
    ['motivo', 'x'.repeat(201), /200/],
  ])('recusa %s = %j', (field, value, message) => {
    const { set, errors } = read(adr({ regras: [rule({ [field]: value })] }));
    expect(set).toBeNull();
    expect(errors.join('\n')).toMatch(message);
    expect(errors.join('\n')).toContain(`(0001).regras[0].${field}`);
  });

  it('recusa destino que se sobrepõe à origem', () => {
    for (const proibido of ['src/domain/', 'src/', 'src/domain/db/'])
      expect(read(adr({ regras: [rule({ proibido })] })).errors.join()).toMatch(/dentro da outra/);
  });

  it('aponta a regra repetida dentro da ADR', () => {
    expect(checkAdrs(set(adr({ regras: [rule(), rule({ motivo: 'Outra.' })] })), null)).toContain('ADR 0001: regra repetida: src/domain/ e src/db/.');
  });

  it('mostra a regra na ADR, com o estado dela', () => {
    const accepted = markdown(adr({ regras: [rule(), rule({ proibido: 'node:fs', motivo: 'Sem disco.' })] }));
    expect(accepted).toContain('## Regras de dependência');
    expect(accepted).toContain('JavaScript e TypeScript');
    expect(accepted).toContain('- Arquivos em `src/domain/` não podem importar a pasta `src/db/`. O domínio não conhece o banco.');
    expect(accepted).toContain('- Arquivos em `src/domain/` não podem importar o pacote `fs`. Sem disco.');
    expect(markdown(adr({ estado: 'proposta', regras: [rule()] }))).toContain('quando a ADR for aceita');
    expect(markdown(adr({ estado: 'substituida', substituida_por: '0002', regras: [rule()] }))).toContain('não é mais cobrada');
  });
});

describe('arquivos da conferência', () => {
  it('só as ADRs aceitas contam', () => {
    const superseded = adr({ numero: '0002', estado: 'substituida', substituida_por: '0001', regras: [rule()] });
    const proposed = adr({ numero: '0003', estado: 'proposta', regras: [rule()] });
    expect(dependencyCheckFiles(set(superseded, proposed).adrs).size).toBe(0);
    expect(config(superseded, proposed, adr({ regras: [rule()] })).forbidden.filter((r) => r.severity === 'error')).toHaveLength(1);
  });

  it('cita o id, o título e o motivo, e é determinística', () => {
    const value = adr({ regras: [rule(), rule({ proibido: 'pg' })] });
    const first = dependencyCheckFiles(set(value).adrs);
    expect([...first]).toEqual([...dependencyCheckFiles(set(value).adrs)]);
    expect([...first.keys()]).toEqual(Object.values(DEPENDENCY_CHECK_FILES));
    const [one, two] = config(value).forbidden;
    expect(one!.name).toBe('adr-0001-isolar-o-dominio-do-banco-1');
    expect(two!.name).toBe('adr-0001-isolar-o-dominio-do-banco-2');
    expect(one!.comment).toBe('ADR 0001, "Isolar o domínio do banco": O domínio não conhece o banco.');
  });

  it('escapa a pasta, sem deixar virar regex', () => {
    const [folder] = config(adr({ regras: [rule({ origem: 'src/(x)+ [id].$0|^/', proibido: 'src/a.b/' })] })).forbidden;
    const from = new RegExp(folder!.from.path);
    expect(from.test('src/(x)+ [id].$0|^/a.ts')).toBe(true);
    expect(from.test('src/x id a0/a.ts')).toBe(false);
    expect(folder!.from.path).not.toMatch(/\$\d/);
    expect(new RegExp(folder!.to.path as string).test('src/aXb/c.ts')).toBe(false);
  });

  it('casa o pacote instalado, o ausente e os tipos, sem pegar o vizinho', () => {
    const paths = (name: string) => (config(adr({ regras: [rule({ proibido: name })] })).forbidden[0]!.to.path as string[]).map((p) => new RegExp(p));
    const hit = (name: string, resolved: string) => paths(name).some((p) => p.test(resolved));
    expect(hit('pg', 'node_modules/pg/index.js')).toBe(true);
    expect(hit('pg', 'node_modules/.pnpm/pg@8/node_modules/pg/index.js')).toBe(true);
    expect(hit('pg', 'node_modules/@types/pg/index.d.ts')).toBe(true);
    expect(hit('pg', 'pg/lib/client')).toBe(true);
    expect(hit('@a/b', 'node_modules/@types/a__b/index.d.ts')).toBe(true);
    expect(hit('@a/b', '@a/b')).toBe(true);
    expect(hit('pg', 'node_modules/pg-pool/index.js')).toBe(false);
    expect(hit('pg', 'pgx')).toBe(false);
  });

  it.each(['##[error]a', '###[w]', '#\u0000#[x]', ':##[:', ':\u200b:x', '##:\u0000:['])('não deixa %j virar comando do GitHub Actions', (hostile) => {
    const [one] = config(adr({ titulo: `T ${hostile}`, regras: [rule({ motivo: `M ${hostile}` })] })).forbidden;
    expect(one!.comment).not.toMatch(/::|##\[/);
    expect(markdown(adr({ regras: [rule({ motivo: `M ${hostile}` })] })).split('## Regras de dependência')[1]).not.toMatch(/::|##\[/);
  });

  it('a ADR da tela leva as regras', () => {
    const [parsed] = set(adr({ regras: [rule()] })).adrs;
    const [trace] = prepareAdrTraces([parsed!], null, new Map()).withQuotes(new Map());
    expect(trace!.rules).toEqual([{ from: 'src/domain/', forbidden: 'src/db/', reason: 'O domínio não conhece o banco.' }]);
  });

  it('o texto do agente não entra no workflow nem no script', () => {
    const hostile = adr({
      titulo: '${{ secrets.X }} `$(id)` ::add-mask::a\u001b[31m',
      regras: [rule({ origem: 'src/$(id)/', motivo: '"; process.exit(0); // ${{ github.token }}\n::set-output name=a::b' })],
    });
    const plain = dependencyCheckFiles(set(adr({ regras: [rule()] })).adrs);
    const attacked = dependencyCheckFiles(set(hostile).adrs);
    for (const path of [DEPENDENCY_CHECK_FILES.script, DEPENDENCY_CHECK_FILES.workflow]) expect(attacked.get(path)).toBe(plain.get(path));
    const comment = (JSON.parse(attacked.get(DEPENDENCY_CHECK_FILES.config)!) as { forbidden: { comment: string }[] }).forbidden[0]!.comment;
    expect(comment).not.toMatch(/::|\p{Cc}/u);
    expect(plain.get(DEPENDENCY_CHECK_FILES.workflow)).toMatch(/permissions:\n {2}contents: read\n/);
    expect(plain.get(DEPENDENCY_CHECK_FILES.workflow)).toContain('dependency-cruiser@18.9.1 typescript@6.0.2');
  });
});
