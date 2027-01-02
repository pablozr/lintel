import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { simpleGit } from 'simple-git';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { PdfTemplate } from '../../../../shared/contracts';
import { GitProjectStore } from '../../projects/adapters/git-project-store';
import { stageHistory } from '../../projects/usecases/list-stage-history';
import { FsArtifactFiles } from '../adapters/fs-artifact-files';
import { GitArtifactCommits } from '../adapters/git-artifact-commits';
import { emptyTemplate, TEMPLATE_FILE } from '../domain/document-template';
import type { ArtifactsDeps } from '../ports';
import { exportPdf } from './export-pdf';
import { exportRequirementsChange } from './export-requirements-change';
import { loadPdfTemplate } from './load-pdf-template';
import { resetPdfTemplate } from './reset-pdf-template';
import { savePdfTemplate } from './save-pdf-template';

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1]);
const PNG_URI = `data:image/png;base64,${PNG.toString('base64')}`;
const requirements = (text: string) => `projeto: Loja
funcionais:
  - id: RF-01
    texto: ${text}
    criterios: [Aparece na lista.]
    inferido: true
nao_funcionais: []
regras: []
glossario: []
perguntas: []
`;

const store = new GitProjectStore();
let root: string;
let dir: string;
let printed: { html: string; footer: string }[];
let chosen: string[];
let deps: ArtifactsDeps;

beforeEach(async () => {
  root = mkdtempSync(join(tmpdir(), 'lintel-modelo-'));
  dir = join(root, 'loja');
  await store.create(dir, { id: 'p1', name: 'Loja', createdAt: '2026-12-29T10:00:00.000Z', archived: false });
  writeFileSync(join(dir, 'requisitos', 'requisitos.yaml'), requirements('O cliente faz um pedido.'));
  writeFileSync(join(dir, 'requisitos', 'requisitos.md'), '# Loja\n\n## Funcionais\n\nPedido.\n\n## Glossário\n\nNada.\n');
  await simpleGit(dir).add('-A').commit('requisitos: v1');
  await store.approve(dir, ['requisitos'], 'requisitos-aprovado-v1', 'Aprovado por Ana');
  printed = [];
  chosen = [];
  deps = {
    files: new FsArtifactFiles(),
    stages: { dir: async () => dir, stage: async (_id, stage) => ({ dir, projectName: 'Loja', versions: await stageHistory({ store }, dir, stage) }) },
    printer: { print: async (html, footer) => (printed.push({ html, footer }), new Uint8Array([37])) },
    pdf: { choose: async (name) => (chosen.push(name), name), write: async () => undefined },
    zip: () => new Uint8Array(),
    commits: new GitArtifactCommits({ check: async () => undefined }),
    issues: {} as ArtifactsDeps['issues'],
    clock: { now: () => '2026-12-29T10:00:00' },
    images: { choose: async () => PNG },
    agentActive: () => false,
  };
});
afterEach(async () => {
  await rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
});

const template = (changes: Partial<PdfTemplate> = {}): PdfTemplate => ({ ...emptyTemplate(), company: 'ACME', ...changes });
const commits = async () => (await simpleGit(dir).log()).all;
const state = async () => ({
  history: await stageHistory({ store }, dir, 'requisitos'),
  changed: await store.changedSince(dir, (await store.approvals(dir))[0]!.commit, ['requisitos']),
});

describe('modelo do PDF num projeto com git', () => {
  it('salvar e voltar ao padrão commitam só modelo/ e não mudam versão nem aprovação', async () => {
    const before = await state();
    expect(before.history[0]?.approval?.version).toBe(1);

    await savePdfTemplate(deps, 'p1', template({ color: '#1a5fb4' }), PNG_URI);
    await savePdfTemplate(deps, 'p1', template({ footer: 'Confidencial', logo: 'logotipo.png' }), null);
    expect(readFileSync(join(dir, TEMPLATE_FILE), 'utf8')).toBe('empresa: ACME\nlogotipo: logotipo.png\nrodape: Confidencial\n');
    await resetPdfTemplate(deps, 'p1');

    expect(await state()).toEqual(before);
    const added = (await commits()).slice(0, 3);
    expect(added.map((c) => c.message)).toEqual(['projeto: volta o PDF ao modelo padrão', 'projeto: atualiza o modelo do PDF', 'projeto: atualiza o modelo do PDF']);
    for (const commit of added) {
      const files = (await simpleGit(dir).raw(['show', '--name-only', '--format=', commit.hash])).trim().split('\n');
      expect(files.every((file) => file.startsWith('modelo/'))).toBe(true);
    }
    expect((await simpleGit(dir).status()).isClean()).toBe(true);
    // Sem nada para tirar, não cria commit.
    const count = (await commits()).length;
    await resetPdfTemplate(deps, 'p1');
    expect((await commits()).length).toBe(count);
  });

  it.each(['Documento.yaml', 'DOCUMENTO.YAML'])('voltar ao padrão também tira %s, do disco e do git', async (name) => {
    mkdirSync(join(dir, 'modelo'));
    writeFileSync(join(dir, 'modelo', name), 'empresa: ACME\n');
    writeFileSync(join(dir, 'modelo', 'marca.png'), PNG);
    await resetPdfTemplate(deps, 'p1');
    expect(existsSync(join(dir, TEMPLATE_FILE))).toBe(false);
    expect(existsSync(join(dir, 'modelo', 'marca.png'))).toBe(true);
    expect((await simpleGit(dir).raw(['ls-files', 'modelo'])).trim()).toBe('modelo/marca.png');
    expect((await simpleGit(dir).status()).isClean()).toBe(true);
  });

  it('voltar ao padrão tira o modelo renomeado só na caixa depois do commit', async () => {
    await savePdfTemplate(deps, 'p1', template(), null);
    renameSync(join(dir, TEMPLATE_FILE), join(dir, 'modelo', 'Documento.yaml'));
    await resetPdfTemplate(deps, 'p1');
    expect((await simpleGit(dir).raw(['ls-files', 'modelo'])).trim()).toBe('');
    expect((await simpleGit(dir).status()).isClean()).toBe(true);
  });

  it('voltar ao padrão tira as duas caixas do git quando o Linux gravou as duas', async () => {
    const git = simpleGit(dir);
    mkdirSync(join(dir, 'modelo'));
    writeFileSync(join(dir, 'modelo', 'Documento.yaml'), 'empresa: ACME\n');
    const blob = (await git.raw(['hash-object', '-w', 'modelo/Documento.yaml'])).trim();
    await git.addConfig('core.ignorecase', 'false');
    for (const name of ['documento.yaml', 'Documento.yaml']) await git.raw(['update-index', '--add', '--cacheinfo', `100644,${blob},modelo/${name}`]);
    await git.commit('modelo do Linux');
    await git.addConfig('core.ignorecase', 'true');
    await resetPdfTemplate(deps, 'p1');
    expect((await git.raw(['ls-files', 'modelo'])).trim()).toBe('');
    expect((await git.status()).isClean()).toBe(true);
  });

  it('não apaga um Documento.yaml que o git ignora', async () => {
    mkdirSync(join(dir, 'modelo'));
    writeFileSync(join(dir, 'modelo', 'Documento.yaml'), 'empresa: ACME\n');
    writeFileSync(join(dir, '.gitignore'), 'modelo/documento.yaml\n', { flag: 'a' });
    await expect(resetPdfTemplate(deps, 'p1')).rejects.toThrow('ignora');
    expect(existsSync(join(dir, TEMPLATE_FILE))).toBe(true);
  });

  it('o modelo muda o PDF sem mudar os requisitos, a versão nem o commit citado', async () => {
    await exportPdf(deps, 'p1', 'requisitos', 'requisitos.md');
    await savePdfTemplate(deps, 'p1', template({ sections: [{ title: 'Glossário', name: '', hidden: true }] }), PNG_URI);
    await exportPdf(deps, 'p1', 'requisitos', 'requisitos.md');
    const [plain, styled] = printed;
    expect(styled!.html).toContain(PNG_URI);
    expect(styled!.html).toContain('<dt>Seções omitidas</dt><dd>Glossário</dd>');
    expect(chosen[1]).toBe(chosen[0]);
    expect(styled!.footer).toBe(plain!.footer);
    expect((await simpleGit(dir).raw(['diff', '--name-only', 'requisitos-aprovado-v1', 'HEAD', '--', 'requisitos'])).trim()).toBe('');

    const view = await loadPdfTemplate(deps, 'p1');
    expect(view).toMatchObject({ saved: true, locked: false, problem: null, logo: PNG_URI, documentSections: ['Funcionais', 'Glossário'] });
  });

  it('o PDF de mudança leva a marca, mas mostra todas as seções', async () => {
    await savePdfTemplate(deps, 'p1', template({ sections: [{ title: 'Alterado', name: '', hidden: true }] }), null);
    writeFileSync(join(dir, 'requisitos', 'requisitos.yaml'), requirements('O cliente faz e cancela um pedido.'));
    await exportRequirementsChange(deps, 'p1');
    expect(printed[0]?.html).toContain('<p class="empresa">ACME</p>');
    expect(printed[0]?.html).toContain('cancela');
    expect(printed[0]?.html).not.toContain('Seções omitidas');
  });

  it('guarda no git a edição feita à mão antes de gravar por cima', async () => {
    mkdirSync(join(dir, 'modelo'));
    writeFileSync(join(dir, TEMPLATE_FILE), '# comentário meu\nempresa: Antiga\n');
    await savePdfTemplate(deps, 'p1', template(), null);
    expect((await simpleGit(dir).raw(['show', `HEAD~1:${TEMPLATE_FILE}`]))).toContain('# comentário meu');
  });

  it.each(['fonte: Arial\n', 'cor: azul\n'])('não sobrescreve um yaml que não entende: %j', async (yaml) => {
    mkdirSync(join(dir, 'modelo'));
    writeFileSync(join(dir, TEMPLATE_FILE), yaml);
    await expect(savePdfTemplate(deps, 'p1', template(), null)).rejects.toThrow('O modelo/documento.yaml tem um erro');
    expect(readFileSync(join(dir, TEMPLATE_FILE), 'utf8')).toBe(yaml);
    expect(await loadPdfTemplate(deps, 'p1')).toMatchObject({ saved: true, locked: true });
    await expect(exportPdf(deps, 'p1', 'requisitos', 'requisitos.md')).rejects.toThrow('O modelo/documento.yaml tem um erro');
    expect(chosen).toEqual([]);
  });

  it('com o agente trabalhando, não grava nem apaga', async () => {
    deps.agentActive = () => true;
    await expect(savePdfTemplate(deps, 'p1', template(), null)).rejects.toThrow('O agente está trabalhando');
    await expect(resetPdfTemplate(deps, 'p1')).rejects.toThrow('O agente está trabalhando');
  });

  it('recusa imagem falsa e logotipo ausente sem gravar nada', async () => {
    const count = (await commits()).length;
    await expect(savePdfTemplate(deps, 'p1', template(), `data:image/png;base64,${Buffer.from('<svg/>').toString('base64')}`)).rejects.toThrow('não é uma imagem');
    await expect(savePdfTemplate(deps, 'p1', template({ logo: 'sumiu.png' }), null)).rejects.toThrow('não está na pasta');
    await expect(savePdfTemplate(deps, 'p1', template({ color: 'red' }), null)).rejects.toThrow('cor:');
    expect((await commits()).length).toBe(count);
    mkdirSync(join(dir, 'modelo'));
    writeFileSync(join(dir, TEMPLATE_FILE), 'logotipo: sumiu.png\n');
    await expect(exportPdf(deps, 'p1', 'requisitos', 'requisitos.md')).rejects.toThrow('sumiu.png não está na pasta');
  });

  it('não segue um link que sai da pasta do projeto', async () => {
    const outside = join(root, 'fora');
    mkdirSync(outside);
    writeFileSync(join(outside, 'documento.yaml'), 'empresa: Fora\n');
    // Junção: no Windows não pede permissão de administrador.
    symlinkSync(outside, join(dir, 'modelo'), 'junction');
    await expect(exportPdf(deps, 'p1', 'requisitos', 'requisitos.md')).rejects.toThrow('link para outro lugar');
    expect(chosen).toEqual([]);

    // Nem o commit que guarda as edições feitas à mão leva os arquivos de fora para o git.
    const count = (await commits()).length;
    await expect(savePdfTemplate(deps, 'p1', template(), null)).rejects.toThrow('link para outro lugar');
    await expect(resetPdfTemplate(deps, 'p1')).rejects.toThrow('link para outro lugar');
    expect((await commits()).length).toBe(count);
  });

  const staged = async () => (await simpleGit(dir).raw(['diff', '--cached', '--name-only'])).trim();
  const committed = async () => (await simpleGit(dir).raw(['show', '--name-only', '--format=', 'HEAD'])).trim().split('\n');
  const folder = () => join(dir, 'modelo');

  it('não leva no commit o que já estava no stage', async () => {
    writeFileSync(join(dir, 'requisitos', 'requisitos.md'), '# Rascunho\n');
    await simpleGit(dir).add('requisitos/requisitos.md');
    await savePdfTemplate(deps, 'p1', template(), PNG_URI);
    expect(await committed()).toEqual(['modelo/documento.yaml', 'modelo/logotipo.png']);
    expect(await staged()).toBe('requisitos/requisitos.md');
  });

  it.each(['Modelo', 'MODELO'])('recusa a pasta escrita como %s', async (name) => {
    mkdirSync(join(dir, name));
    writeFileSync(join(dir, name, 'documento.yaml'), 'empresa: ACME\n');
    const message = `A pasta ${name} precisa se chamar modelo, em minúsculas.`;
    await expect(exportPdf(deps, 'p1', 'requisitos', 'requisitos.md')).rejects.toThrow(message);
    await expect(savePdfTemplate(deps, 'p1', template(), null)).rejects.toThrow(message);
    expect(await loadPdfTemplate(deps, 'p1')).toMatchObject({ locked: true, problem: message });
  });

  it('recusa um yaml que não está em UTF-8, sem sobrescrever', async () => {
    mkdirSync(folder());
    const bytes = Buffer.from('empresa: Informação\n', 'latin1');
    writeFileSync(join(dir, TEMPLATE_FILE), bytes);
    await expect(exportPdf(deps, 'p1', 'requisitos', 'requisitos.md')).rejects.toThrow('Salve o arquivo em UTF-8');
    await expect(savePdfTemplate(deps, 'p1', template(), null)).rejects.toThrow('Salve o arquivo em UTF-8');
    expect(await loadPdfTemplate(deps, 'p1')).toMatchObject({ locked: true, problem: expect.stringContaining('UTF-8') });
    expect(readFileSync(join(dir, TEMPLATE_FILE))).toEqual(bytes);
  });

  it('recusa link em qualquer nível de modelo/, sem commitar o que está do outro lado', async () => {
    const outside = join(root, 'fora');
    mkdirSync(outside);
    writeFileSync(join(outside, 'segredo.txt'), 'de fora');
    mkdirSync(join(folder(), 'imagens'), { recursive: true });
    symlinkSync(outside, join(folder(), 'imagens', 'fotos'), 'junction');
    const count = (await commits()).length;
    const message = 'modelo/imagens/fotos é um link';
    await expect(savePdfTemplate(deps, 'p1', template(), null)).rejects.toThrow(message);
    await expect(resetPdfTemplate(deps, 'p1')).rejects.toThrow(message);
    await expect(exportPdf(deps, 'p1', 'requisitos', 'requisitos.md')).rejects.toThrow(message);
    expect((await commits()).length).toBe(count);
  });

  it('junção quebrada é erro, não o PDF padrão', async () => {
    symlinkSync(join(root, 'sumiu'), folder(), 'junction');
    await expect(exportPdf(deps, 'p1', 'requisitos', 'requisitos.md')).rejects.toThrow('link para outro lugar');
    expect(chosen).toEqual([]);
    expect(await loadPdfTemplate(deps, 'p1')).toMatchObject({ locked: true, problem: expect.stringContaining('link para outro lugar') });
  });

  it('logotipo grande demais vira um aviso no diálogo', async () => {
    mkdirSync(folder());
    writeFileSync(join(dir, TEMPLATE_FILE), 'logotipo: logotipo.png\n');
    writeFileSync(join(folder(), 'logotipo.png'), Buffer.concat([PNG, Buffer.alloc(1024 * 1024)]));
    expect(await loadPdfTemplate(deps, 'p1')).toMatchObject({ saved: true, logo: null, problem: expect.stringContaining('passa de 1024 kB') });
  });

  it.each([
    ['*.png', 'logotipo.png'],
    ['documento.yaml', 'documento.yaml'],
  ])('não apaga nem sobrescreve o que o git ignora (%s)', async (pattern, name) => {
    writeFileSync(join(dir, '.gitignore'), `${pattern}\n`);
    mkdirSync(folder());
    const file = join(folder(), name);
    const content = 'empresa: Minha\n';
    writeFileSync(file, content);
    const message = `O git ignora modelo/${name}`;
    await expect(resetPdfTemplate(deps, 'p1')).rejects.toThrow(message);
    await expect(savePdfTemplate(deps, 'p1', template(), PNG_URI)).rejects.toThrow(message);
    expect(readFileSync(file, 'utf8')).toBe(content);

    // Arquivo que o app ainda ia criar: nada é gravado.
    rmSync(folder(), { recursive: true });
    await expect(savePdfTemplate(deps, 'p1', template(), PNG_URI)).rejects.toThrow(message);
    expect(existsSync(join(folder(), 'documento.yaml'))).toBe(false);
    expect(existsSync(join(folder(), 'logotipo.png'))).toBe(false);
  });

  it('com a pasta modelo/ no .gitignore, explica em vez de falhar no git add', async () => {
    await savePdfTemplate(deps, 'p1', template(), null);
    writeFileSync(join(dir, '.gitignore'), 'modelo/\n');
    const count = (await commits()).length;
    await expect(savePdfTemplate(deps, 'p1', template({ company: 'Outra' }), null)).rejects.toThrow('O git ignora modelo/');
    await expect(resetPdfTemplate(deps, 'p1')).rejects.toThrow('O git ignora modelo/');
    expect(readFileSync(join(dir, TEMPLATE_FILE), 'utf8')).toBe('empresa: ACME\n');
    expect((await commits()).length).toBe(count);

    rmSync(folder(), { recursive: true });
    await simpleGit(dir).raw(['rm', '-r', '-q', '--cached', 'modelo']);
    await expect(savePdfTemplate(deps, 'p1', template(), null)).rejects.toThrow('O git ignora modelo/');
    expect(existsSync(folder())).toBe(false);
  });

  it('o commit do app aceita arquivo apagado, sem mudança e repositório sem commit', async () => {
    const other = join(root, 'novo');
    mkdirSync(other);
    const git = simpleGit(other);
    await git.init();
    await git.addConfig('user.name', 'Ana');
    await git.addConfig('user.email', 'ana@example.com');
    writeFileSync(join(other, 'a.md'), 'a');
    writeFileSync(join(other, 'b.md'), 'b');
    writeFileSync(join(other, 'resto.md'), 'resto');
    await git.add('resto.md');
    await deps.commits.commit(other, ['a.md', 'b.md'], 'primeiro');
    rmSync(join(other, 'a.md'));
    await deps.commits.commit(other, ['a.md', 'b.md'], 'apaga');
    await deps.commits.commit(other, ['b.md'], 'nada');
    expect((await git.log()).all.map((c) => c.message)).toEqual(['apaga', 'primeiro']);
    expect((await git.raw(['ls-tree', '--name-only', 'HEAD'])).trim()).toBe('b.md');
    expect((await git.raw(['diff', '--cached', '--name-only'])).trim()).toBe('resto.md');
  });
});
