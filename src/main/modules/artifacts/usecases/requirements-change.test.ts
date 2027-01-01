import { beforeEach, expect, it } from 'vitest';
import type { StageVersion } from '../../../../shared/contracts';
import { compareRequirements } from '../domain/requirements-change';
import { checkRequirements, readRequirements, requirementsMarkdown } from '../domain/requirements';
import type { ArtifactsDeps } from '../ports';
import { exportRequirementsChange } from './export-requirements-change';
import { loadRequirementsChange } from './load-requirements-change';
import { withdrawChange } from './withdraw-change';

const M1 = '2026-12-10-1400';
const M2 = '2026-12-17-1000';
const item = (id: string, texto: string, meeting: string, t: string) =>
  `  - id: ${id}\n    texto: ${texto}\n    criterios:\n      - Funciona.\n    origem: { reuniao: ${meeting}, t: "${t}", falante: Helena }\n`;

const APPROVED = `projeto: Loja
funcionais:
${item('RF-01', 'O sistema deve listar os pedidos.', M1, '00:10')}${item('RF-02', 'O sistema deve exportar em PDF.', M1, '00:20')}${item('RF-03', 'O sistema deve avisar por e-mail.', M1, '00:30')}glossario:
  - { termo: Pedido, definicao: Compra confirmada. }
perguntas:
  - { id: PA-01, pergunta: Qual e-mail?, sobre: [RF-03] }
`;
/** RF-01 mudou, RF-02 ficou, RF-03 saiu e RF-04 entrou. */
const CURRENT = `projeto: Loja
funcionais:
${item('RF-01', 'O sistema deve listar os pedidos do mês.', M2, '00:10')}${item('RF-02', 'O sistema deve exportar em PDF.', M1, '00:20')}${item('RF-04', 'O sistema deve avisar no celular.', M2, '00:40')}glossario:
  - { termo: Pedido, definicao: Compra paga. }
perguntas:
  - { id: PA-02, pergunta: Qual celular?, sobre: [RF-04] }
removidos:
  - id: RF-03
    motivo: O aviso passa a ser no celular.
    origem: { reuniao: ${M2}, t: "00:30", falante: Helena }
`;
const SOURCE = 'requisitos/requisitos.yaml';

const meetings = new Map(
  [M1, M2].map((m) => [m, ['00:10', '00:20', '00:30', '00:40'].map((clock) => ({ clock, speaker: 'Helena', text: `Fala ${clock} de ${m}.` }))]),
);
let disk: Map<string, string>;
let commits: string[];
let html: string;
let versions: StageVersion[];
let deps: ArtifactsDeps;

beforeEach(() => {
  disk = new Map([[SOURCE, CURRENT]]);
  commits = [];
  html = '';
  versions = [
    { hash: 'h3', date: '2026-12-17', message: 'c' },
    { hash: 'h2', date: '2026-12-11', message: 'b', approval: { version: 1, by: 'Ana', date: '2026-12-11T10:00:00' } },
    { hash: 'h1', date: '2026-12-10', message: 'a' },
  ];
  deps = {
    stages: { stage: async () => ({ dir: 'C:/p', projectName: 'Loja', versions }) },
    files: {
      readBytes: async () => null,
      assertPlainFolder: async () => undefined,
      read: async (_dir: string, path: string) => disk.get(path) ?? null,
      write: async (_dir: string, path: string, text: string) => void disk.set(path, text),
      meetingSegments: async () => meetings,
    },
    commits: {
      commit: async (_dir: string, paths: string[], message: string) => void commits.push(`${message}|${paths.join()}`),
      read: async (_dir: string, hash: string, path: string) => (hash === 'h2' && path === SOURCE ? APPROVED : null),
    },
    pdf: { choose: async (name: string) => name, write: async () => undefined },
    printer: { print: async (page: string) => ((html = page), new Uint8Array()) },
    clock: { now: () => '2026-12-18T10:00:00' },
  } as unknown as ArtifactsDeps;
});

const load = () => loadRequirementsChange(deps, 'p');

it('lê só as reuniões dos itens alterados, incluindo a origem aprovada e a retirada', async () => {
  deps.commits.read = async () => APPROVED.replace('reuniao: ' + M1 + ', t: "00:20"', 'reuniao: igual, t: "00:20"');
  disk.set(SOURCE, CURRENT.replace(M1, 'igual').replace(`reuniao: ${M2}, t: "00:30"`, 'reuniao: retirada, t: "00:30"'));
  deps.files.meetingSegments = async (_, names) => {
    expect(names).toEqual(new Set([M1, M2, 'retirada']));
    return meetings;
  };
  expect((await load()).items[0]?.before?.speech?.quote).toBe(`Fala 00:10 de ${M1}.`);
});

it('compara por ID com a versão aprovada: o que mudou, saiu e entrou, com a fala nova', async () => {
  const view = await load();
  expect(view.approved).toMatchObject({ version: 1, by: 'Ana' });
  expect(view.items.map((i) => [i.id, !!i.before, !!i.after])).toEqual([['RF-01', true, true], ['RF-03', true, false], ['RF-04', false, true]]);
  expect(view.items[0]).toMatchObject({
    before: { text: 'O sistema deve listar os pedidos.', speech: { meeting: M1 } },
    after: { text: 'O sistema deve listar os pedidos do mês.' },
    speech: { meeting: M2, time: '00:10', speaker: 'Helena', quote: `Fala 00:10 de ${M2}.` },
  });
  expect(view.items[1]).toMatchObject({ reason: 'O aviso passa a ser no celular.', speech: { time: '00:30' } });
  expect(view.others).toEqual([
    'Glossário, muda Pedido: de "Compra confirmada." para "Compra paga."',
    'Pergunta em aberto, entra PA-02: Qual celular? (sobre RF-04)',
    'Pergunta em aberto, sai PA-01: Qual e-mail? (sobre RF-03)',
  ]);
});

it.each([
  ['sobre: [RF-02]', 'sobre RF-02'],
  ['sobre: [RF-03], origem: { reuniao: 2026-12-17-1000, t: "00:10", falante: Helena }', 'Helena'],
])('mostra a mudança só nos dados da pergunta (%s)', async (fields, expected) => {
  disk.set(SOURCE, APPROVED.replace('sobre: [RF-03]', fields));
  expect((await load()).others).toEqual([expect.stringContaining('muda PA-01')]);
  await exportRequirementsChange(deps, 'p');
  expect(html).toContain(expected);
});

it('mudar a ordem não é mudança, e sem aprovação não há o que comparar', async () => {
  const [head, first = '', rest] = APPROVED.split(/(?= {2}- id: RF-0[12])/);
  disk.set(SOURCE, `${head}${rest?.split('glossario:')[0]}${first}glossario:${APPROVED.split('glossario:')[1]}`);
  expect(await load()).toMatchObject({ items: [], others: [], problem: null });
  versions = versions.map(({ approval: _approval, ...v }) => v);
  disk.set(SOURCE, CURRENT);
  expect(await load()).toMatchObject({ approved: null, items: [] });
});

it('mudança que cita a mesma fala de antes aparece sem fala que a explique', async () => {
  disk.set(SOURCE, APPROVED.replace('listar os pedidos', 'mostrar os pedidos'));
  expect((await load()).items).toMatchObject([{ id: 'RF-01', speech: null }]);
  await exportRequirementsChange(deps, 'p');
  expect(html).toContain('nenhuma fala nova explica esta mudança');
});

it('o PDF leva só o que mudou, com antes, depois e a fala', async () => {
  expect(await exportRequirementsChange(deps, 'p')).toBe('loja-requisitos-mudanca-v3.pdf');
  for (const part of ['Mudança nos requisitos de Loja', 'aprovada por Ana em 11 de dezembro de 2026', 'listar os pedidos.', 'listar os pedidos <ins>do mês</ins>.', 'Fala 00:10 de', 'Versão para aprovação'])
    expect(html).toContain(part);
  expect(html).not.toContain('RF-02');
  disk.set(SOURCE, APPROVED);
  await expect(exportRequirementsChange(deps, 'p')).rejects.toThrow('Nada mudou');
});

/** O corpo do PDF quando só o texto e o critério do RF-01 mudam de `before` para `after`. */
async function changedBody(before: string, after: string, criteria: [string, string] = ['Funciona.', 'Funciona.']): Promise<string> {
  const source = (text: string, criterion: string) =>
    `projeto: Loja\nfuncionais:\n  - { id: RF-01, texto: ${JSON.stringify(text)}, criterios: [${JSON.stringify(criterion)}] }\n`;
  deps.commits.read = async () => source(before, criteria[0]);
  disk.set(SOURCE, source(after, criteria[1]));
  await exportRequirementsChange(deps, 'p');
  return html.slice(html.indexOf('<main>'));
}

it('o PDF risca o que saiu e sublinha o que entrou, no texto e nos critérios', async () => {
  const body = await changedBody('Pedido acima de R$ 1.000 vai ao gerente.', 'Pedido acima de R$ 5.000 vai ao gerente.', [
    'O gerente avisa em 24 horas.',
    'O gerente avisa em 48 horas.',
  ]);
  expect(body).toContain('<p>Pedido acima de R$ <del>1.000</del> vai ao gerente.</p>');
  expect(body).toContain('<p>Pedido acima de R$ <ins>5.000</ins> vai ao gerente.</p>');
  expect(body).toContain('<li>O gerente avisa em <del>24</del> horas.</li>');
  expect(body).toContain('<li>O gerente avisa em <ins>48</ins> horas.</li>');
  // Sem depender só de cor: o papel pode sair em preto e branco.
  expect(html).toMatch(/del \{[^}]*line-through/);
  expect(html).toMatch(/ins \{[^}]*underline/);
});

it('no PDF, item que só entra ou só sai, frase sem par e texto acima do limite ficam sem marca', async () => {
  await exportRequirementsChange(deps, 'p');
  const body = html.slice(html.indexOf('<main>'));
  expect(body.match(/<(del|ins)>.*?<\/\1>/g)).toEqual(['<ins>do mês</ins>']);
  expect(await changedBody('Enviar o aviso por e-mail.', 'Guardar cada nota fiscal emitida.')).not.toMatch(/<(del|ins)>/);
  const long = 'palavra '.repeat(300);
  expect(await changedBody(`${long}velha`, `${long}nova`)).not.toMatch(/<(del|ins)>/);
});

it('no PDF, HTML no requisito continua texto, mesmo com a mudança no meio dele', async () => {
  const body = await changedBody(
    'Mostrar <script>alert("um")</script> & <b>nome</b> do cliente na tela.',
    'Mostrar <script>alert("dois")</script> & <i>nome</i> do cliente na tela.',
  );
  expect(body).not.toMatch(/<\/?(script|b|i)>/);
  expect(body).toContain('&#60;script&#62;alert(&#34;<del>um</del>&#34;)&#60;/script&#62; &#38; &#60;<del>b</del>&#62;nome');
  expect(body).toContain('&#60;script&#62;alert(&#34;<ins>dois</ins>&#34;)&#60;/script&#62; &#38; &#60;<ins>i</ins>&#62;nome');
});

it('no PDF, a tag que entra ou sai inteira continua texto dentro da marca', async () => {
  const [plain, tagged] = ['Mostrar o nome do cliente na tela.', 'Mostrar o nome <img src=x onerror="alert(1)"> & foto do cliente na tela.'];
  const escaped = '&#60;img src=x onerror=&#34;alert(1)&#34;&#62; &#38; foto';
  expect(await changedBody(plain, tagged)).toContain(`<p>Mostrar o nome <ins>${escaped}</ins> do cliente na tela.</p>`);
  expect(await changedBody(tagged, plain)).toContain(`<p>Mostrar o nome <del>${escaped}</del> do cliente na tela.</p>`);
});

it('no PDF, a marca não muda o texto: negrito, link, código e id de reunião saem como antes', async () => {
  const body = await changedBody(
    'Enviar **o aviso velho** de [cada pedido](https://loja.test/a) em `modo um`, como na 2026-12-10-1400.',
    'Enviar **o aviso novo** de [cada compra](https://loja.test/a) em `modo dois`, como na 2026-12-17-1400.',
  );
  expect(body).toContain(
    '<p>Enviar <strong>o aviso <del>velho</del></strong> de <a href="https://loja.test/a">cada <del>pedido</del></a> em <code>modo <del>um</del></code>, como na <del>10</del>/12/2026, 14:00.</p>',
  );
  expect(body).toContain(
    '<p>Enviar <strong>o aviso <ins>novo</ins></strong> de <a href="https://loja.test/a">cada <ins>compra</ins></a> em <code>modo <ins>dois</ins></code>, como na <ins>17</ins>/12/2026, 14:00.</p>',
  );
});

it('tirar da mudança devolve o item ao que era, com as perguntas dele, e não toca nos outros', async () => {
  expect((await withdrawChange(deps, 'p', 'RF-01')).items.map((i) => i.id)).toEqual(['RF-03', 'RF-04']);
  expect((await withdrawChange(deps, 'p', 'RF-03')).items.map((i) => i.id)).toEqual(['RF-04']);
  expect((await withdrawChange(deps, 'p', 'RF-04')).items).toEqual([]);
  expect(commits[0]).toBe('requisitos: tira RF-01 da mudança|requisitos/requisitos.yaml,requisitos/requisitos.md');

  const back = readRequirements(disk.get(SOURCE) ?? '').requirements;
  const approved = readRequirements(APPROVED).requirements;
  expect(back?.functional).toEqual(approved?.functional);
  expect(back?.questions).toEqual(approved?.questions);
  expect(back?.removed).toEqual([]);
  expect(disk.get(SOURCE)).toContain('origem: { reuniao: 2026-12-10-1400, t: "00:30", falante: Helena }');
  expect(disk.get('requisitos/requisitos.md')).toContain('avisar por e-mail');
  await expect(withdrawChange(deps, 'p', 'RF-02')).rejects.toThrow('não está mais na mudança');
});

it.each(['requisitos/requisitos.md', 'requisitos/revisao.md'])('com %s preso, tirar da mudança falha, desfaz o yaml e dá para tentar de novo', async (locked) => {
  const read = deps.files.read;
  deps.files.read = async (dir, path) => {
    if (path === locked) throw new Error(`Não deu para ler ${path}.`);
    return read(dir, path);
  };
  await expect(withdrawChange(deps, 'p', 'RF-01')).rejects.toThrow(locked);
  expect([disk.get(SOURCE), disk.get('requisitos/requisitos.md'), commits]).toEqual([CURRENT, undefined, []]);

  deps.files.read = read;
  expect((await withdrawChange(deps, 'p', 'RF-01')).items.map((i) => i.id)).toEqual(['RF-03', 'RF-04']);
});

it('se outro programa mudou o yaml, a falha não o sobrescreve e mantém o erro original', async () => {
  const other = `${CURRENT}# editado por fora\n`;
  deps.files.read = async (_, path) => {
    if (path !== 'requisitos/requisitos.md') return disk.get(path) ?? null;
    disk.set(SOURCE, other);
    throw new Error('Não deu para ler o documento.');
  };
  await expect(withdrawChange(deps, 'p', 'RF-01')).rejects.toThrow(
    'Não deu para ler o documento. requisitos/requisitos.yaml ficou alterado, sem commit.',
  );
  expect([disk.get(SOURCE), commits]).toEqual([other, []]);
});

it.each(['read', 'write'] as const)('se a reversão falha no %s, mantém o erro original e avisa do yaml', async (broken) => {
  const { read, write } = deps.files;
  let failed = false;
  deps.files.read = async (dir, path) => {
    if (path === 'requisitos/requisitos.md') {
      failed = true;
      throw new Error('Não deu para ler o documento.');
    }
    if (failed && broken === 'read') throw new Error('yaml preso');
    return read(dir, path);
  };
  deps.files.write = async (dir, path, text) => {
    if (failed && broken === 'write') throw new Error('yaml preso');
    return write(dir, path, text);
  };
  await expect(withdrawChange(deps, 'p', 'RF-01')).rejects.toThrow(
    'Não deu para ler o documento. requisitos/requisitos.yaml ficou alterado, sem commit.',
  );
  expect(disk.get(SOURCE)).not.toBe(CURRENT);
  expect(commits).toEqual([]);
});

it('tirar da mudança recria uma seção que ficou vazia', async () => {
  disk.set(SOURCE, `projeto: Loja\nfuncionais: []\nremovidos:\n  - { id: RF-01, motivo: Não precisa. }\n`);
  await withdrawChange(deps, 'p', 'RF-01');
  expect(readRequirements(disk.get(SOURCE) ?? '').requirements?.functional.map((i) => i.id)).toEqual(['RF-01']);
});

it('confere o registro do que saiu e o mostra no documento', () => {
  const read = (source: string) => {
    const { requirements } = readRequirements(source);
    if (!requirements) throw new Error('não leu');
    return requirements;
  };
  expect(checkRequirements(read(CURRENT), meetings)).toEqual([]);
  expect(requirementsMarkdown(read(CURRENT), meetings)).toContain('## Itens retirados\n\n- **RF-03.** O aviso passa a ser no celular.');
  expect(requirementsMarkdown(read(APPROVED), meetings)).not.toContain('Itens retirados');
  const reused = read(CURRENT.replace('id: RF-04', 'id: RF-03').replace('sobre: [RF-04]', 'sobre: [RF-03]'));
  expect(checkRequirements(reused, meetings).map((p) => p.message)).toEqual([expect.stringContaining('ainda existe como item')]);
  const bare = read(`${APPROVED}removidos:\n  - { id: RF-09 }\n`);
  expect(checkRequirements(bare, meetings).map((p) => p.message)).toEqual(['Retirado sem motivo.', expect.stringContaining('Retirado sem origem')]);
});

it('usa a primeira fala por segundo e a primeira retirada por ID em mudanças grandes', () => {
  const before = structuredClone(readRequirements(APPROVED).requirements!);
  const after = structuredClone(readRequirements(CURRENT).requirements!);
  const first = before.functional[0]!;
  before.functional = Array.from({ length: 20 }, (_, i) => ({ ...first, id: 'RF-' + i }));
  after.functional = [];
  after.removed = [{ id: 'RF-19', reason: 'Primeira', origin: null }, { id: 'RF-19', reason: 'Outra', origin: null }];
  const lines = [
    { clock: '00:10', speaker: 'Helena', text: 'Primeira fala' },
    { clock: '00:10', speaker: 'Helena', text: 'Outra fala' },
  ];
  const result = compareRequirements(before, after, new Map([[M1, lines]]));
  expect(result.items.at(-1)).toMatchObject({ reason: 'Primeira', before: { speech: { quote: 'Primeira fala' } } });
});

it('duas retiradas ao mesmo tempo ficam as duas, cada uma com o seu commit', async () => {
  await Promise.all([withdrawChange(deps, 'p', 'RF-01'), withdrawChange(deps, 'p', 'RF-04')]);
  expect((await load()).items.map((i) => i.id)).toEqual(['RF-03']);
  expect(commits).toHaveLength(2);
});

it('commit que falha ao tirar um item desfaz o yaml e o documento', async () => {
  deps.commits.commit = async () => Promise.reject(new Error('index.lock'));
  await expect(withdrawChange(deps, 'p', 'RF-01')).rejects.toThrow('index.lock');
  expect(disk.get(SOURCE)).toBe(CURRENT);
  expect(disk.get('requisitos/requisitos.md')).toContain('listar os pedidos do mês');
});

it('commit que falha ao tirar um item deixa tentar de novo', async () => {
  const { commit } = deps.commits;
  deps.commits.commit = async () => Promise.reject(new Error('index.lock'));
  await expect(withdrawChange(deps, 'p', 'RF-01')).rejects.toThrow('index.lock');
  deps.commits.commit = commit;
  await withdrawChange(deps, 'p', 'RF-01');
  expect(commits).toHaveLength(1);
});
