import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterAll, describe, expect, it } from 'vitest';
import { openAppData } from './adapters/app-data-session';
import { claudeCommand } from './domain/command';
import { appData, projectFiles, snapshot, transcript, writeFiles } from './mcp.fixture';
import { MAX_LIMIT, MAX_TEXT, NOT_SHARED, UNREADABLE } from './domain/result';
import type { AccessSession } from './ports';
import { listSharedProjects } from './usecases/list-shared-projects';
import { searchDecisions } from './usecases/search-decisions';
import { searchRequirements } from './usecases/search-requirements';
import { searchSpeeches } from './usecases/search-speeches';

const bases: string[] = [];
afterAll(() => bases.forEach((base) => rmSync(base, { recursive: true, force: true })));

function setup(files?: Record<string, string>, shared = ['loja']) {
  const data = appData(
    [
      { id: 'loja', name: 'Loja', ...(files ? { files } : {}) },
      { id: 'segredo', name: 'Segredo' },
    ],
    shared,
  );
  bases.push(data.base);
  const run = async <T>(read: (session: AccessSession) => Promise<T>): Promise<T> => {
    const session = openAppData(data.userData);
    try {
      return await read(session);
    } finally {
      session.close();
    }
  };
  return { ...data, dir: data.dirs.get('loja')!, run };
}

const tools = (projeto: string): ((s: AccessSession) => Promise<unknown>)[] => [
  (s: AccessSession) => searchRequirements(s, { projeto }),
  (s: AccessSession) => searchDecisions(s, { projeto }),
  (s: AccessSession) => searchSpeeches(s, { projeto, busca: 'pix' }),
];

describe('consultas de outros agentes', () => {
  it('responde "por que Pix?" com a ADR e a fala, sem gravar nada', async () => {
    const { run, base, userData } = setup();
    const before = snapshot(join(base, 'projetos'));
    const database = snapshot(userData)['lintel.sqlite'];

    const { resultados } = await run((s) => searchDecisions(s, { projeto: 'loja', busca: 'pix taxa' }));
    expect(resultados).toMatchObject([
      {
        arquivo: 'adr/0001-cobrar-por-pix.md',
        estado: 'aceita',
        origens: [{ requisito: 'RF-01', fala: { reuniao: '2026-12-20-1400', data: '2026-12-20', mmss: '00:05', falante: 'Helena' } }],
      },
    ]);
    expect((await run((s) => searchRequirements(s, { projeto: 'loja', busca: 'comprovante' }))).resultados).toMatchObject([
      { id: 'RF-01', arquivo: 'requisitos/requisitos.yaml', fala: { mmss: '00:05' } },
    ]);
    expect((await run((s) => searchSpeeches(s, { projeto: 'loja', busca: 'CARTAO alta' }))).resultados).toMatchObject([
      { mmss: '00:05', falante: 'Helena', data: '2026-12-20' },
    ]);

    expect(snapshot(join(base, 'projetos'))).toEqual(before);
    expect(snapshot(userData)['lintel.sqlite']).toBe(database);
  });

  it('não distingue projeto não liberado de inexistente, e ignora ids estranhos', async () => {
    const { run } = setup();
    for (const id of ['segredo', 'nada', '..', '../segredo', 'C:\\Windows'])
      for (const tool of tools(id)) await expect(run(tool)).rejects.toThrow(NOT_SHARED);
    expect((await run(listSharedProjects)).projetos).toEqual([{ id: 'loja', nome: 'Loja', arquivado: false }]);
  });

  it('um id liberado que não está no índice não vira caminho', async () => {
    const { run } = setup(undefined, ['../segredo']);
    for (const tool of tools('../segredo')) await expect(run(tool)).rejects.toThrow(NOT_SHARED);
  });

  it('vale a lista do momento da chamada, e settings quebrado não libera nada', async () => {
    const { run, share, settingsFile } = setup();
    const session = openAppData(join(settingsFile, '..'));
    await expect(searchRequirements(session, { projeto: 'loja' })).resolves.toMatchObject({ total: 1 });
    share([]);
    await expect(searchRequirements(session, { projeto: 'loja' })).rejects.toThrow(NOT_SHARED);
    session.close();

    for (const broken of ['{ quebrado', '{"agentAccess":{"projects":["loja"]}}', '{"agentAccess":"loja"}']) {
      writeFileSync(settingsFile, broken);
      await expect(run((s) => searchRequirements(s, { projeto: 'loja' }))).rejects.toThrow(NOT_SHARED);
      expect((await run(listSharedProjects)).projetos).toEqual([]);
    }
    rmSync(settingsFile);
    await expect(run((s) => searchRequirements(s, { projeto: 'loja' }))).rejects.toThrow(NOT_SHARED);
  });

  it('oculta os dados em tudo o que sai e não deixa buscar pelo nome escondido', async () => {
    const files = projectFiles('loja', 'Loja da Helena Prado', { ocultarDados: { nomes: ['Helena Prado'] } });
    for (const [path, content] of Object.entries(files))
      if (path !== 'projeto.yaml')
        files[path] = content.replaceAll('Cobrar por Pix', 'Pix da Helena').replaceAll('Escolhemos Pix.', 'Helena Prado escolheu Pix, ligue (11) 98765-4321.');
    files['reunioes/2026-12-20-1400/transcricao.json'] = transcript(
      [[5000, 'Sou Helena Prado, meu CPF é 529.982.247-25 e quero Pix.']],
      { 'sistema:0': 'Helena Prado' },
    );
    const { run, userData } = setup(files);

    const outputs = [await run(listSharedProjects), ...(await Promise.all(tools('loja').map((tool) => run(tool))))];
    const text = JSON.stringify(outputs);
    expect(text).not.toMatch(/helena|prado|529\.982|98765/i);
    expect(text).toContain('PESSOA_OCULTA_1');
    expect(text).toContain('CPF_OCULTO_1');
    expect(text).toContain('TELEFONE_OCULTO_1');
    // Datas, horários e o id da reunião não são dado pessoal.
    expect(text).toContain('2026-12-20-1400');
    expect((await run((s) => searchDecisions(s, { projeto: 'loja' }))).resultados[0]!.arquivo).toBe('adr/0001-*.md');

    for (const busca of ['helena', 'prado', '529.982.247-25']) {
      expect((await run((s) => searchSpeeches(s, { projeto: 'loja', busca }))).total).toBe(0);
      expect((await run((s) => searchRequirements(s, { projeto: 'loja', busca }))).total).toBe(0);
      expect((await run((s) => searchDecisions(s, { projeto: 'loja', busca }))).total).toBe(0);
    }
    // Os marcadores novos ficam só na memória.
    const db = new DatabaseSync(join(userData, 'lintel.sqlite'), { readOnly: true });
    expect(db.prepare('SELECT count(*) AS n FROM redactions').get()).toEqual({ n: 0 });
    db.close();
  });

  it('um ocultarDados que não se entende conta como ligado', async () => {
    const files = projectFiles('loja', 'Loja', { ocultarDados: 'sim' });
    files['reunioes/2026-12-20-1400/transcricao.json'] = transcript([[5000, 'Meu CPF é 529.982.247-25, pague por Pix.']]);
    const { run } = setup(files);
    const found = await run((s) => searchSpeeches(s, { projeto: 'loja', busca: 'pix' }));
    expect(found.resultados[0]!.texto).toBe('Meu CPF é CPF_OCULTO_1, pague por Pix.');
  });

  it('sem um projeto.yaml legível, nada sai do projeto', async () => {
    const { run, dir } = setup();
    for (const yaml of ['id: [quebrado', 'id: outro\nnome: Loja\n']) {
      writeFileSync(join(dir, 'projeto.yaml'), yaml);
      for (const tool of tools('loja')) await expect(run(tool)).rejects.toThrow(UNREADABLE);
      const listed = await run(listSharedProjects);
      expect(listed.projetos).toEqual([]);
      expect(listed.avisos).toHaveLength(1);
    }
  });

  it('YAML e transcrição quebrados viram aviso, sem caminho do disco', async () => {
    const { run, dir, base } = setup();
    writeFiles(dir, {
      'requisitos/requisitos.yaml': 'funcionais: [quebrado',
      'adr/adrs.yaml': 'adrs: [quebrado',
      'reunioes/2026-12-22-0900/transcricao.json': '{',
    });
    const requirements = await run((s) => searchRequirements(s, { projeto: 'loja' }));
    expect(requirements.total).toBe(0);
    expect(requirements.avisos.join(' ')).toMatch(/YAML.*transcrição estragada/);
    const decisions = await run((s) => searchDecisions(s, { projeto: 'loja' }));
    expect(decisions.total).toBe(0);
    expect(decisions.avisos.length).toBeGreaterThan(0);
    expect((await run((s) => searchSpeeches(s, { projeto: 'loja', busca: 'pix' }))).total).toBe(1);
    expect(JSON.stringify([requirements, decisions])).not.toContain(base.split('\\').at(-1));
  });

  it('não segue um link para fora do projeto', async () => {
    const { run, dir, base } = setup();
    const outside = join(base, 'fora');
    writeFiles(outside, {
      'requisitos.yaml': 'funcionais: [{ id: RF-99, texto: conteúdo de fora }]',
      'transcricao.json': transcript([[0, 'conteúdo de fora']]),
    });
    rmSync(join(dir, 'requisitos'), { recursive: true });
    // Junção: no Windows, não pede a permissão que o link simbólico pede.
    symlinkSync(outside, join(dir, 'requisitos'), 'junction');
    mkdirSync(join(dir, 'reunioes'), { recursive: true });
    symlinkSync(outside, join(dir, 'reunioes', '2026-12-23-1000'), 'junction');

    const found = await run((s) => searchRequirements(s, { projeto: 'loja' }));
    expect(found.total).toBe(0);
    expect(found.avisos.join(' ')).toContain('aponta para fora');
    expect((await run((s) => searchSpeeches(s, { projeto: 'loja', busca: 'fora' }))).total).toBe(0);
  });

  it('lê enquanto o app está gravando no banco', async () => {
    const { run, userData } = setup();
    const db = new DatabaseSync(join(userData, 'lintel.sqlite'));
    db.exec('BEGIN IMMEDIATE; DELETE FROM projects');
    expect((await run((s) => searchRequirements(s, { projeto: 'loja' }))).total).toBe(1);
    db.exec('ROLLBACK');
    db.close();
  });

  it('uma pasta que sumiu não esconde os outros projetos', async () => {
    const { run, dirs } = setup(undefined, ['loja', 'segredo']);
    rmSync(dirs.get('segredo')!, { recursive: true });
    const listed = await run(listSharedProjects);
    expect(listed.projetos).toMatchObject([{ id: 'loja' }]);
    expect(listed.avisos).toHaveLength(1);
    await expect(run((s) => searchRequirements(s, { projeto: 'segredo' }))).rejects.toThrow(UNREADABLE);
  });

  it('um projeto novo, só com a ficha, responde vazio', async () => {
    const { run } = setup({ 'projeto.yaml': projectFiles('loja', 'Loja')['projeto.yaml']! });
    for (const tool of tools('loja')) await expect(run(tool)).resolves.toMatchObject({ total: 0 });
  });

  it('a máscara não estraga o id da segunda reunião do mesmo minuto', async () => {
    const files = projectFiles('loja', 'Loja', { ocultarDados: { nomes: ['Helena'] } });
    files['reunioes/2026-12-20-1400-2/transcricao.json'] = transcript([[3_725_000, 'Pix de novo.']]);
    const { run } = setup(files);
    const found = await run((s) => searchSpeeches(s, { projeto: 'loja', busca: 'novo' }));
    expect(found.resultados).toMatchObject([{ reuniao: '2026-12-20-1400-2', mmss: expect.stringMatching(/^[\d:]+$/) }]);
  });

  it('um YAML que se multiplica por referências vira aviso', async () => {
    const levels = Array.from({ length: 12 }, (_, i) => `a${i + 1}: &a${i + 1} [${Array(9).fill(`*a${i}`).join(', ')}]`);
    const { run, dir } = setup();
    writeFiles(dir, { 'requisitos/requisitos.yaml': ['a0: &a0 [x]', ...levels].join('\n') });
    expect(await run((s) => searchRequirements(s, { projeto: 'loja' }))).toMatchObject({ total: 0, avisos: [expect.stringContaining('YAML')] });
  });

  it('o nome oculto não sai por um id nem por um campo que falta', async () => {
    const files = projectFiles('loja', 'Loja', { ocultarDados: { nomes: ['Helena'] } });
    files['requisitos/requisitos.yaml'] = files['requisitos/requisitos.yaml']!.replace('id: RF-01', 'id: RF-Helena');
    files['adr/adrs.yaml'] = 'modo: completo\nadrs:\n  - numero: Helena\n';
    const { run } = setup(files);
    const text = JSON.stringify(await Promise.all(tools('loja').map((tool) => run(tool))));
    expect(text).not.toMatch(/helena/i);
    expect(text).toContain('PESSOA_OCULTA_1');
  });

  it('o comando protege um caminho que o PowerShell mudaria', () => {
    const paths = { executable: 'C:\\Program Files\\Lintel.exe', script: 'C:\\app\\mcp-server.js' };
    expect(claudeCommand({ ...paths, userData: 'C:\\Ana Prado\\lintel' })).toBe(
      'claude mcp add --env ELECTRON_RUN_AS_NODE=1 --env "LINTEL_USER_DATA=C:\\Ana Prado\\lintel" --scope user lintel "C:\\Program Files\\Lintel.exe" "C:\\app\\mcp-server.js"',
    );
    expect(claudeCommand({ ...paths, userData: "C:\\D'Ávila $teste\\lintel" })).toContain("--env 'LINTEL_USER_DATA=C:\\D''Ávila $teste\\lintel' --scope");
  });

  it('dentro de aspas simples, dobra também as aspas simples tipográficas', () => {
    const command = claudeCommand({ executable: 'a', script: 'b', userData: 'C:\\D\u2018\u2019\u201a\u201b $x' });
    expect(command).toContain("'LINTEL_USER_DATA=C:\\D\u2018\u2018\u2019\u2019\u201a\u201a\u201b\u201b $x'");
  });

  // O próprio PowerShell diz o que entendeu de cada caminho.
  it.runIf(process.platform === 'win32')('o PowerShell recebe o caminho como ele é', () => {
    const paths = [
      "C:\\D'Ávila $teste\\lintel",
      'C:\\D\u2019Ávila $env `n\\lintel',
      'C:\\\u2018a\u201ab\u201bc $(1)\\lintel',
      'C:\\\u201caspas\u201d \u201e\\lintel',
      'C:\\Ana Prado\\lintel',
    ];
    const script = paths
      .map((userData) => claudeCommand({ executable: 'a', script: 'b', userData }))
      .map((command) => `Write-Output ${command.slice(command.indexOf('ELECTRON_RUN_AS_NODE=1 --env ') + 'ELECTRON_RUN_AS_NODE=1 --env '.length, command.indexOf(' --scope'))}`)
      .join('\n');
    const encoded = Buffer.from(`[Console]::OutputEncoding = [Text.Encoding]::UTF8\n${script}`, 'utf16le').toString('base64');
    const output = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    expect(output.trim().split(/\r?\n/)).toEqual(paths.map((path) => `LINTEL_USER_DATA=${path}`));
  }, 60_000);

  it('o palpite privado do projeto liberado não sai em nenhuma ferramenta (ADR-0054)', async () => {
    const { run, userData } = setup();
    const answer = 'Pix no cofre azul';
    const db = new DatabaseSync(join(userData, 'lintel.sqlite'), { enableForeignKeyConstraints: false });
    db.prepare("INSERT INTO hunch_rounds (run_id, project_id, questions, decisions, links) VALUES ('r1', 'loja', ?, 'v1', ?)").run(
      JSON.stringify([{ question: 'Como a loja cobra por Pix no cofre azul?', options: [answer, 'Cartão'], answer }]),
      JSON.stringify([{ question: 'Como a loja cobra por Pix no cofre azul?', decision: 'D-01' }]),
    );
    db.close();
    for (const call of [(s: AccessSession) => listSharedProjects(s), ...tools('loja')]) {
      const found = JSON.stringify(await run(call));
      expect(found).toContain('oja');
      expect(found).not.toContain('cofre azul');
    }
    expect((await run((s) => searchDecisions(s, { projeto: 'loja', busca: 'cofre' }))).total).toBe(0);
  });

  it('limita a quantidade e o tamanho e avisa que cortou', async () => {
    const files = projectFiles('loja', 'Loja');
    files['reunioes/2026-12-20-1400/transcricao.json'] = transcript(
      Array.from({ length: 80 }, (_, i): [number, string] => [i * 5000, `pix ${'a'.repeat(2 * MAX_TEXT)}`]),
    );
    const { run } = setup(files);
    const found = await run((s) => searchSpeeches(s, { projeto: 'loja', busca: 'pix', limite: 999 }));
    expect(found).toMatchObject({ total: 80, cortado: true });
    expect(found.resultados.length).toBeLessThanOrEqual(MAX_LIMIT);
    expect(found.resultados[0]!.texto).toHaveLength(MAX_TEXT + 1);
    expect((await run((s) => searchSpeeches(s, { projeto: 'loja', busca: 'pix', limite: 2 }))).resultados).toHaveLength(2);
    await expect(run((s) => searchSpeeches(s, { projeto: 'loja', busca: ' ! ' }))).rejects.toThrow('ao menos uma palavra');
  });

  it('banco ausente ou de outra versão é erro claro, sem criar arquivo', () => {
    const { base, userData } = setup();
    const empty = join(base, 'vazio');
    mkdirSync(empty);
    expect(() => openAppData(empty)).toThrow('não foi encontrado');
    expect(snapshot(empty)).toEqual({});

    const db = new DatabaseSync(join(userData, 'lintel.sqlite'));
    db.exec('PRAGMA user_version = 9999');
    db.close();
    expect(() => openAppData(userData)).toThrow('outra versão');
  });
});
