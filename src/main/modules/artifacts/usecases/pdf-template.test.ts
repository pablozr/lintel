import { mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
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
    stages: { stage: async (_id, stage) => ({ dir, projectName: 'Loja', versions: await stageHistory({ store }, dir, stage) }) },
    printer: { print: async (html, footer) => (printed.push({ html, footer }), new Uint8Array([37])) },
    pdf: { choose: async (name) => (chosen.push(name), name), write: async () => undefined },
    zip: () => new Uint8Array(),
    commits: new GitArtifactCommits(),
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
});
