import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync } from 'node:fs';
import * as fsp from 'node:fs/promises';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { GitRepo } from '../../../platform/git';
import { FsArtifactFiles } from '../adapters/fs-artifact-files';
import { GitArtifactCommits } from '../adapters/git-artifact-commits';
import { readPendencies } from '../domain/agenda';
import type { ArtifactsDeps } from '../ports';
import { buildNextAgenda, loadAgenda, markAgendaItem } from './agenda';
import { decideCoverage } from './decide-coverage';

vi.mock('node:fs/promises', async (original) => {
  const real = await original<typeof import('node:fs/promises')>();
  return { ...real, readFile: vi.fn(real.readFile) };
});

const real = await vi.importActual<typeof import('node:fs/promises')>('node:fs/promises');

// O git é de verdade, vários processos por teste: com a CPU ocupada, o padrão de 20 s estourou.
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const M1 = '2026-12-10-1400';
const M2 = '2026-12-17-1400';
const AGENDA = 'projeto/pauta.yaml';
const origin = (t: string) => `origem: { reuniao: ${M1}, t: "${t}", falante: Helena }`;
const question = (id: string, text: string, from = '') => `  - { id: ${id}, pergunta: "${text}"${from && `, ${origin(from)}`} }\n`;
const requirements = (questions: string, extra = '') => `projeto: Loja
funcionais:
  - { id: RF-01, texto: O sistema deve vender., criterios: [Vende.], ${origin('00:10')} }
${extra}perguntas:
${questions || '  []\n'}`;
const QUESTIONS = question('PA-01', 'O gerente aprova pelo celular?', '00:10') + question('PA-02', 'Qual o prazo de entrega?');
const COVERAGE = `falas:\n  - { pedido: Mandar a lista do mês., ${origin('00:40')} }\n`;
const ATA = `# Ata

## Decisões

- **D1.** Nada. \`00:10\`

## Pendências

- **P1.** Levantar o volume de pedidos. Responsável: Marina. Prazo: sexta. \`01:05\`
- ==Ver o contrato com o contador.==

## Próximos passos

- Nada.
`;

let dir: string;
let deps: ArtifactsDeps;
const files = new FsArtifactFiles();

const transcript = (meeting: string) =>
  files.write(
    dir,
    `reunioes/${meeting}/transcricao.json`,
    JSON.stringify({ segmentos: [10_000, 40_000, 65_000].map((ms) => ({ inicioMs: ms, fimMs: ms + 1000, falante: 'sistema:0', trilha: 'sistema', texto: `Fala ${ms}.`, palavras: [] })), versao: 2, falantes: { 'sistema:0': 'Helena' } }),
  );
const write = (path: string, text: string) => files.write(dir, path, text);
const build = () => buildNextAgenda(deps, 'p');
const load = () => loadAgenda(deps, dir);
const git = (...args: string[]) => spawnSync('git', args, { cwd: dir, encoding: 'utf8' }).stdout.trim();
const status = (view: { items: { text: string; status: string }[] }) => Object.fromEntries(view.items.map((i) => [i.text, i.status]));
const keyOf = async (text: string) => (await load()).items.find((i) => i.text.startsWith(text))!.key;

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), 'lintel-agenda-'));
  await new GitRepo(dir).init();
  let tick = 0;
  deps = {
    stages: { stage: async () => ({ dir }) },
    files,
    commits: new GitArtifactCommits({ check: async () => undefined }),
    clock: { now: () => `2026-12-11T12:00:0${tick++}.000Z` },
    agentActive: () => false,
  } as unknown as ArtifactsDeps;
  await transcript(M1);
  await write('requisitos/requisitos.yaml', requirements(QUESTIONS));
  await write('requisitos/cobertura.yaml', COVERAGE);
  await write(`ata/${M1}.md`, ATA);
});

afterEach(async () => {
  vi.mocked(fsp.readFile).mockImplementation(real.readFile);
  await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
});

it('junta perguntas, pendências e falas, cada uma com a origem, num commit só da pauta', async () => {
  const view = await build();
  expect(view.items.map((i) => [i.kind, i.text, i.origin])).toEqual([
    ['pergunta', 'O gerente aprova pelo celular?', { meeting: M1, time: '00:10', speaker: 'Helena' }],
    ['pergunta', 'Qual o prazo de entrega?', null],
    ['pendencia', 'Levantar o volume de pedidos. Responsável: Marina. Prazo: sexta.', { meeting: M1, time: '01:05', speaker: 'Helena' }],
    ['pendencia', 'Ver o contrato com o contador.', { meeting: M1, time: null, speaker: null }],
    ['fala', 'Mandar a lista do mês.', { meeting: M1, time: '00:40', speaker: 'Helena' }],
  ]);
  expect(view).toMatchObject({ newMeeting: null, left: 0, problems: [], built: { lastMeeting: M1 } });
  expect(view.markdown).toContain('- Qual o prazo de entrega? (sem fala de origem)');
  expect(view.markdown).toContain('(reunião de 10/12/2026 14:00, 00:40)');
  expect(git('log', '-1', '--name-only', '--format=')).toBe(AGENDA);
});

it('linha da ata fora do formato entra crua, e "Nenhuma." não é item', () => {
  expect(readPendencies('## Pendências\n\nMarina liga amanhã `00:10`\n- **P2.** Sem tempo.\n  Continua aqui.\n')).toEqual([
    { text: 'Marina liga amanhã `00:10`', time: null },
    { text: 'Sem tempo. Continua aqui.', time: null },
  ]);
  expect(readPendencies('## Pendências\n\nNenhuma.\n')).toEqual([]);
  expect(readPendencies('# Ata sem a seção')).toEqual([]);
});

it('sem reunião nova nada muda de situação; com ela, o que os arquivos resolveram aparece', async () => {
  await build();
  const answered = requirements(question('PA-02', 'Qual o prazo de entrega?'), `  - { id: RF-02, texto: O sistema deve listar., criterios: [Lista.], ${origin('00:40')} }\n`);
  await write('requisitos/requisitos.yaml', answered);
  expect((await load()).items.every((i) => i.status === 'aberto')).toBe(true);

  await transcript(M2);
  const view = await load();
  expect(view.newMeeting).toBe(M2);
  expect(status(view)).toMatchObject({
    'O gerente aprova pelo celular?': 'respondido',
    'Qual o prazo de entrega?': 'aberto',
    'Mandar a lista do mês.': 'resolvido',
    'Ver o contrato com o contador.': 'aberto',
  });
  expect(view.markdown).not.toContain('celular');
});

it('id reaproveitado com outra pergunta conta a antiga como respondida', async () => {
  await build();
  await write('requisitos/requisitos.yaml', requirements(question('PA-01', 'Vende para fora do país?')));
  await transcript(M2);
  expect(status(await load())['O gerente aprova pelo celular?']).toBe('respondido');
  const rebuilt = await build();
  expect(rebuilt.items.filter((i) => i.kind === 'pergunta').map((i) => i.text)).toEqual(['Vende para fora do país?']);
});

it.each([
  ['ausente', null],
  ['inválido', 'perguntas: [\n'],
  ['com perguntas que não é lista', 'perguntas: nenhuma\n'],
  ['sem a chave perguntas', 'projeto: Loja\n'],
  ['com perguntas nulo', 'perguntas:\n'],
  ['com a pergunta sem texto', 'perguntas:\n  - { id: PA-02 }\n'],
  ['com a pergunta sem id', 'perguntas:\n  - { pergunta: Qual o prazo? }\n'],
  ['com texto no lugar de pergunta', 'perguntas:\n  - { id: PA-02, texto: Qual o prazo de entrega? }\n'],
  ['com a pergunta como mapa', 'perguntas:\n  - { id: PA-02, pergunta: { texto: Qual o prazo de entrega? } }\n'],
  ['com as perguntas em texto simples', 'perguntas:\n  - Qual o prazo de entrega?\n'],
])('requisitos.yaml %s não dá pergunta por respondida', async (_name, yaml) => {
  await build();
  await transcript(M2);
  if (yaml === null) await files.remove(dir, 'requisitos/requisitos.yaml');
  else await write('requisitos/requisitos.yaml', yaml);
  const view = await load();
  expect(status(view)['Qual o prazo de entrega?']).toBe('desconhecido');
  expect(view.problems[0]).toContain('desconhecida');
  expect((await build()).items.map((i) => i.text)).toContain('Qual o prazo de entrega?');
});

it('a marca da pessoa vence a calculada, nos dois sentidos', async () => {
  await build();
  const contract = await keyOf('Ver o contrato');
  expect(status(await markAgendaItem(deps, 'p', contract, true))['Ver o contrato com o contador.']).toBe('resolvido');
  expect(git('log', '-1', '--name-only', '--format=')).toBe(AGENDA);

  await write('requisitos/requisitos.yaml', requirements(question('PA-02', 'Qual o prazo de entrega?')));
  await transcript(M2);
  const phone = await keyOf('O gerente');
  const view = await markAgendaItem(deps, 'p', phone, false);
  expect(view.items.find((i) => i.key === phone)).toMatchObject({ status: 'aberto', manual: true });
  await expect(markAgendaItem(deps, 'p', 'não existe', true)).rejects.toThrow('não está mais');
});

it('montar de novo leva o que está em aberto, sem duplicar, e o resolvido não volta', async () => {
  await build();
  await markAgendaItem(deps, 'p', await keyOf('Levantar'), true);
  await markAgendaItem(deps, 'p', await keyOf('Mandar'), true);
  // A ata da reunião seguinte repete uma pendência e traz outra.
  await transcript(M2);
  await write(`ata/${M2}.md`, '## Pendências\n\n- **P1.** Ver o contrato com o contador.\n- **P2.** Marcar a visita.\n');

  const first = await build();
  const texts = ['O gerente aprova pelo celular?', 'Qual o prazo de entrega?', 'Ver o contrato com o contador.', 'Marcar a visita.'];
  expect(first.items.map((i) => i.text)).toEqual(texts);
  expect((await build()).items.map((i) => i.text)).toEqual(texts);
  expect(first.built?.lastMeeting).toBe(M2);
});

it('com uma entrada ilegível, a pergunta que ainda está na lista segue em aberto', async () => {
  await build();
  await transcript(M2);
  await write('requisitos/requisitos.yaml', requirements(`${question('PA-01', 'O gerente aprova pelo celular?')}  - { id: PA-02 }\n`));
  expect(status(await load())).toMatchObject({ 'O gerente aprova pelo celular?': 'aberto', 'Qual o prazo de entrega?': 'desconhecido' });
});

it('lista de perguntas vazia dá todas por respondidas, sem aviso', async () => {
  await build();
  await transcript(M2);
  await write('requisitos/requisitos.yaml', requirements(''));
  const view = await load();
  expect(view.problems).toEqual([]);
  expect(status(view)['Qual o prazo de entrega?']).toBe('respondido');
});

const speeches = (view: { items: { kind: string; text: string }[] }) => view.items.filter((i) => i.kind === 'fala').map((i) => i.text);

it('a fala atendida não volta enquanto o item existir, e volta se ele sair', async () => {
  await build();
  const listing = `  - { id: RF-02, texto: O sistema deve listar., criterios: [Lista.], ${origin('00:40')} }\n`;
  await write('requisitos/requisitos.yaml', requirements(QUESTIONS, listing));
  // cobertura.yaml ainda traz a fala.
  expect(speeches(await build())).toEqual([]);
  expect(speeches(await build())).toEqual([]);
  // Com o arquivo ilegível não dá para saber: ela continua fora.
  await write('requisitos/requisitos.yaml', 'perguntas: [\n');
  expect(speeches(await build())).toEqual([]);

  await write('requisitos/requisitos.yaml', requirements(QUESTIONS));
  expect(speeches(await build())).toEqual(['Mandar a lista do mês.']);
  expect(speeches(await build())).toEqual(['Mandar a lista do mês.']);
});

it('a fala descartada volta quando o descarte é desfeito', async () => {
  await build();
  const decisions = 'projeto/falas-sem-requisito.yaml';
  await write(decisions, `falas:\n  - { pedido: Mandar a lista do mês., ${origin('00:40')}, decisao: nao, itens: 0 }\n`);
  expect(speeches(await build())).toEqual([]);
  // Com o arquivo de decisões ilegível, ninguém desfez nada: ela continua fora.
  await write(decisions, 'falas: [\n');
  expect(speeches(await build())).toEqual([]);
  await write(decisions, 'falas: []\n');
  expect(speeches(await build())).toEqual(['Mandar a lista do mês.']);
});

it('a pendência resolvida à mão não volta por estar repetida na ata nova', async () => {
  await build();
  await markAgendaItem(deps, 'p', await keyOf('Ver o contrato'), true);
  await transcript(M2);
  await write(`ata/${M2}.md`, '## Pendências\n\n- **P1.** ver o contrato com o contador.\n- **P2.** Marcar a visita.\n');
  const expected = ['Levantar o volume de pedidos. Responsável: Marina. Prazo: sexta.', 'Marcar a visita.'];
  for (let i = 0; i < 2; i++) expect((await build()).items.filter((item) => item.kind === 'pendencia').map((item) => item.text)).toEqual(expected);
});

it('pauta.yaml quebrado é mostrado e nunca sobrescrito', async () => {
  await write(AGENDA, 'itens: [\n');
  const view = await load();
  expect(view).toMatchObject({ broken: true, built: null, items: [] });
  expect(view.problems[0]).toContain('pauta.yaml');
  await expect(build()).rejects.toThrow('não grava por cima');
  await expect(markAgendaItem(deps, 'p', 'x', true)).rejects.toThrow('não grava por cima');
  expect(await files.read(dir, AGENDA)).toBe('itens: [\n');
});

it('a pauta para em 15, diz quantos ficaram de fora e não os perde', async () => {
  const many = Array.from({ length: 18 }, (_, i) => question(`PA-${i}`, `Pergunta ${i}?`)).join('');
  await write('requisitos/requisitos.yaml', requirements(many));
  const view = await build();
  // 18 perguntas, 2 pendências e 1 fala.
  expect(view.items).toHaveLength(15);
  expect(view.left).toBe(6);
  expect(view.markdown).toContain('6 itens ficaram de fora');

  // As 15 primeiras são respondidas, e a ata some: o que estava de fora tem de vir da pauta.
  await write('requisitos/requisitos.yaml', requirements([15, 16, 17].map((i) => question(`PA-${i}`, `Pergunta ${i}?`)).join('')));
  await files.remove(dir, `ata/${M1}.md`);
  expect((await build()).items.map((i) => i.text)).toEqual([
    'Pergunta 15?',
    'Pergunta 16?',
    'Pergunta 17?',
    'Levantar o volume de pedidos. Responsável: Marina. Prazo: sexta.',
    'Ver o contrato com o contador.',
    'Mandar a lista do mês.',
  ]);
});

const originOf = (view: { items: { text: string; origin: unknown }[] }, text: string) => view.items.find((i) => i.text.startsWith(text))!.origin;
const spoken = (time: string, meeting = M1) => ({ meeting, time, speaker: 'Helena' });

it('ao remontar, a origem velha dá lugar à que os arquivos apontam agora', async () => {
  await build();
  await write('requisitos/requisitos.yaml', requirements(question('PA-01', 'O gerente aprova pelo celular?', '00:40') + question('PA-02', 'Qual o prazo de entrega?')));
  await write(`ata/${M1}.md`, ATA.replace('`01:05`', '`00:10`'));
  const view = await build();
  expect(originOf(view, 'O gerente')).toEqual(spoken('00:40'));
  expect(originOf(view, 'Levantar')).toEqual(spoken('00:10'));
});

it('ao remontar, o item sem fala ganha a origem, e uma origem boa nunca vira vazia', async () => {
  await build();
  await write('requisitos/requisitos.yaml', requirements(question('PA-01', 'O gerente aprova pelo celular?') + question('PA-02', 'Qual o prazo de entrega?', '00:40')));
  await write(`ata/${M1}.md`, ATA.replace('contador.==', 'contador.==\n- **P3.** Sem tempo agora.').replace(' `01:05`', ''));
  await markAgendaItem(deps, 'p', await keyOf('Qual o prazo'), false);
  const view = await build();
  expect(originOf(view, 'Qual o prazo')).toEqual(spoken('00:40'));
  expect(view.items.find((i) => i.text.startsWith('Qual o prazo'))).toMatchObject({ manual: true });
  expect(originOf(view, 'O gerente')).toEqual(spoken('00:10'));
});

it('reescrever o pedido na mesma fala não traz de volta o que a pessoa resolveu', async () => {
  await build();
  await markAgendaItem(deps, 'p', await keyOf('Mandar'), true);
  await write('requisitos/cobertura.yaml', COVERAGE.replace('Mandar a lista do mês.', 'Enviar a lista mensal.'));
  expect(speeches(await build())).toEqual([]);
});

it.each(['de_fora', 'falas_atendidas', 'resolvidos'])('pauta.yaml cortado antes de %s é erro e não é sobrescrito', async (key) => {
  await build();
  const saved = (await files.read(dir, AGENDA))!;
  const cut = saved.slice(0, saved.indexOf(`\n${key}:`) + 1);
  await write(AGENDA, cut);
  const view = await load();
  expect(view).toMatchObject({ broken: true, built: null });
  expect(view.problems[0]).toContain(key);
  await expect(build()).rejects.toThrow('não grava por cima');
  expect(await files.read(dir, AGENDA)).toBe(cut);
});

it('com o agente trabalhando, montar e marcar são recusados sem gravar nada', async () => {
  await build();
  const key = await keyOf('Ver o contrato');
  const saved = await files.read(dir, AGENDA);
  const head = git('rev-parse', 'HEAD');
  deps.agentActive = () => true;
  await expect(markAgendaItem(deps, 'p', key, true)).rejects.toThrow('agente está trabalhando');
  await write(`ata/${M1}.md`, `${ATA}\n## Pendências extra\n`.replace('## Próximos passos', '- Outra cobrança.\n\n## Próximos passos'));
  await expect(build()).rejects.toThrow('agente está trabalhando');
  expect(await files.read(dir, AGENDA)).toBe(saved);
  expect(git('rev-parse', 'HEAD')).toBe(head);
});

it('duas marcas ao mesmo tempo ficam as duas', async () => {
  await build();
  const keys = [await keyOf('Ver o contrato'), await keyOf('Levantar')];
  await Promise.all(keys.map((key) => markAgendaItem(deps, 'p', key, true)));
  expect((await load()).items.filter((i) => i.status === 'resolvido').map((i) => i.key).sort()).toEqual([...keys].sort());
  expect(git('status', '--porcelain', '--', AGENDA)).toBe('');
});

it('uma marca que falha não trava a fila nem passa o erro adiante', async () => {
  await build();
  const key = await keyOf('Ver o contrato');
  const [failed, next] = await Promise.allSettled([markAgendaItem(deps, 'p', 'não existe', true), markAgendaItem(deps, 'p', key, true)]);
  expect([failed.status, next.status]).toEqual(['rejected', 'fulfilled']);
});

it('o sufixo -10 é mais novo que o -2', async () => {
  const second = `${M1}-2`;
  const tenth = `${M1}-10`;
  await transcript(second);
  await write(`ata/${second}.md`, '## Pendências\n\n- **P1.** Da segunda.\n');
  await build();
  await transcript(tenth);
  expect((await load()).newMeeting).toBe(tenth);
  await write(`ata/${tenth}.md`, '## Pendências\n\n- **P1.** Da décima.\n');
  const view = await build();
  expect(view.built?.lastMeeting).toBe(tenth);
  expect(view.newMeeting).toBeNull();
  expect(view.items.map((i) => i.text)).toContain('Da décima.');
});

const DECISIONS = 'projeto/falas-sem-requisito.yaml';
/** Outro programa segura o arquivo, da leitura de número `from` em diante. */
function hold(path: string, from = 1) {
  let reads = 0;
  vi.mocked(fsp.readFile).mockImplementation(((file: string, options: 'utf8') =>
    file.replaceAll('\\', '/').endsWith(path) && ++reads >= from
      ? Promise.reject(Object.assign(new Error('resource busy'), { code: 'EBUSY' }))
      : real.readFile(file, options)) as typeof fsp.readFile);
}
const release = () => vi.mocked(fsp.readFile).mockImplementation(real.readFile);

// A pauta é lida para montar e de novo para comparar antes de gravar.
it.each([
  [AGENDA, 1],
  [AGENDA, 2],
  ['requisitos/requisitos.yaml', 1],
  ['requisitos/cobertura.yaml', 1],
  [DECISIONS, 1],
  [`ata/${M1}.md`, 1],
  [`reunioes/${M1}/transcricao.json`, 1],
])('com %s preso (leitura %i), montar falha sem perder as marcas nem prender a fila', async (path, from) => {
  await write(DECISIONS, 'falas: []\n');
  await build();
  await markAgendaItem(deps, 'p', await keyOf('Ver o contrato'), true);
  const saved = await files.read(dir, AGENDA);
  const head = git('rev-parse', 'HEAD');

  hold(path, from);
  await expect(build()).rejects.toThrow(`Não deu para ler ${path}`);
  release();
  expect(await files.read(dir, AGENDA)).toBe(saved);
  expect(git('rev-parse', 'HEAD')).toBe(head);
  expect((await build()).items.map((i) => i.text)).not.toContain('Ver o contrato com o contador.');
});

// O arquivo é lido para decidir e de novo para comparar antes de gravar.
it.each([1, 2])('com as decisões presas (leitura %i), decidir falha sem apagar as anteriores', async (from) => {
  await write('requisitos/cobertura.yaml', `${COVERAGE}  - { pedido: Avisar o contador., ${origin('01:05')} }\n`);
  await decideCoverage(deps, 'p', [{ meeting: M1, time: '00:40' }], 'nao');
  const saved = await files.read(dir, DECISIONS);

  hold(DECISIONS, from);
  await expect(decideCoverage(deps, 'p', [{ meeting: M1, time: '01:05' }], 'nao')).rejects.toThrow(`Não deu para ler ${DECISIONS}`);
  release();
  expect(await files.read(dir, DECISIONS)).toBe(saved);
});

/** Abre o arquivo sem compartilhar, como um antivírus ou sincronizador. Volta com ele já preso. */
async function lockOnWindows(path: string, ms: number) {
  const script = `$f = [IO.File]::Open($env:LOCKED_FILE, 'Open', 'Read', 'None'); 'preso'; Start-Sleep -Milliseconds ${ms}; $f.Close()`;
  const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], { env: { ...process.env, LOCKED_FILE: join(dir, path) } });
  const closed = once(child, 'close');
  await once(child.stdout, 'data');
  return async () => {
    child.kill();
    await closed;
  };
}

it.runIf(process.platform === 'win32')('no Windows, com a pauta presa de verdade, montar espera ou falha, e a marca fica', async () => {
  await build();
  await markAgendaItem(deps, 'p', await keyOf('Ver o contrato'), true);
  const saved = await files.read(dir, AGENDA);

  const free = await lockOnWindows(AGENDA, 60_000);
  await expect(build()).rejects.toThrow(`Não deu para ler ${AGENDA}`);
  await free();
  expect(await files.read(dir, AGENDA)).toBe(saved);

  // Numa máquina ocupada a trava curta pode durar mais que as tentativas: aí é erro. A marca fica nos dois casos.
  const short = await lockOnWindows(AGENDA, 100);
  await build().catch((error: Error) => expect(error.message).toContain('outro programa'));
  await short();
  expect((await build()).items.map((i) => i.text)).not.toContain('Ver o contrato com o contador.');
});

it('a pendência gravada sem fala ganha a da mesma pendência numa ata nova', async () => {
  await build();
  const key = await keyOf('Ver o contrato');
  await markAgendaItem(deps, 'p', key, false);
  await transcript(M2);
  await write(`ata/${M2}.md`, '## Pendências\n\n- **P1.** Ver o contrato com o contador. `00:40`\n');
  const view = await build();
  expect(view.items.find((i) => i.key === key)).toMatchObject({ manual: true, origin: spoken('00:40', M2) });
  expect(view.items.filter((i) => i.text.startsWith('Ver o contrato'))).toHaveLength(1);
});

it('a pendência que já tem fala fica com a da primeira reunião', async () => {
  await build();
  await transcript(M2);
  await write(`ata/${M2}.md`, '## Pendências\n\n- **P1.** Levantar o volume de pedidos. Responsável: Marina. Prazo: sexta. `00:40`\n');
  expect(originOf(await build(), 'Levantar')).toEqual(spoken('01:05'));
});

it.each([
  ['CRLF', (text: string) => text.replace(/\n/g, '\r\n')],
  ['BOM', (text: string) => `\uFEFF${text}`],
])('pauta salva por outro editor com %s continua valendo, com as marcas', async (_name, change) => {
  await build();
  await markAgendaItem(deps, 'p', await keyOf('Ver o contrato'), true);
  await write(AGENDA, change((await files.read(dir, AGENDA))!));
  expect((await build()).items.map((i) => i.text)).not.toContain('Ver o contrato com o contador.');
});

it('decisões vazias são arquivo com erro: decidir não grava por cima', async () => {
  await write(DECISIONS, '');
  await expect(decideCoverage(deps, 'p', [{ meeting: M1, time: '00:40' }], 'nao')).rejects.toThrow('está com erro');
  expect(await files.read(dir, DECISIONS)).toBe('');
});

it('a mesma linha duas vezes na ata fica com a primeira fala', async () => {
  await write(`ata/${M1}.md`, '## Pendências\n\n- **P1.** Ligar ao banco. `00:10`\n- **P2.** Ligar ao banco. `01:05`\n');
  expect(originOf(await build(), 'Ligar ao banco')).toEqual(spoken('00:10'));
});

it('marcar um item e decidir uma fala ao mesmo tempo não fazem dois commits juntos', async () => {
  await build();
  const key = await keyOf('Ver o contrato');
  const { commits } = deps;
  let open = 0;
  let most = 0;
  deps.commits = Object.assign(Object.create(commits) as typeof commits, {
    commit: async (...args: Parameters<typeof commits.commit>) => {
      most = Math.max(most, ++open);
      await new Promise((resolve) => setTimeout(resolve, 200));
      await commits.commit(...args).finally(() => open--);
    },
  });
  await Promise.allSettled([markAgendaItem(deps, 'p', key, true), decideCoverage(deps, 'p', [{ meeting: M1, time: '00:40' }], 'nao')]);
  expect(most).toBe(1);
});

it('commit que falha não deixa nada preparado para o commit de outra ação', async () => {
  await build();
  const key = await keyOf('Ver o contrato');
  const lock = `.git/${git('symbolic-ref', 'HEAD')}.lock`;
  await write(lock, '');
  await expect(markAgendaItem(deps, 'p', key, true)).rejects.toThrow();
  await rm(join(dir, lock));
  expect(git('diff', '--cached', '--name-only')).toBe('');
  expect(git('status', '--porcelain', '--', AGENDA)).not.toBe('');
});

it('repetir a marca depois de um commit que falhou grava no git', async () => {
  await build();
  const key = await keyOf('Ver o contrato');
  await write('.git/index.lock', '');
  await expect(markAgendaItem(deps, 'p', key, true)).rejects.toThrow();
  await rm(join(dir, '.git', 'index.lock'));
  await markAgendaItem(deps, 'p', key, true);
  expect(git('status', '--porcelain', '--', AGENDA)).toBe('');
});
