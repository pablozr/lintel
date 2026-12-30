import { mkdtempSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { FsArtifactFiles } from '../adapters/fs-artifact-files';
import type { ArtifactsDeps } from '../ports';
import { exportAgendaPdf } from './export-agenda-pdf';

const M1 = '2026-12-10-1400';
const files = new FsArtifactFiles();
let dir: string;
let printed: { html: string; footer: string }[];
let written: { path: string; bytes: Uint8Array }[];
let names: string[];
let chosen: string | null;
let deps: ArtifactsDeps;

const write = (path: string, text: string) => files.write(dir, path, text);
const item = (tipo: string, texto: string, estado = 'calculado', origem = 'null') =>
  `  - { tipo: ${tipo}, chave: ${JSON.stringify(texto)}, texto: ${JSON.stringify(texto)}, origem: ${origem}, estado: ${estado} }\n`;
const agenda = (items: string, left = '') =>
  write('projeto/pauta.yaml', `data: "2026-12-11T12:00:00"\nultima_reuniao: ${M1}\nitens:\n${items || '  []\n'}${left ? `de_fora:\n${left}` : 'de_fora: []\n'}falas_atendidas: []\nresolvidos: []\n`);
const run = () => exportAgendaPdf(deps, 'p');
const html = () => printed[0]!.html;

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), 'lintel-pauta-pdf-'));
  printed = [];
  written = [];
  names = [];
  chosen = 'C:/out/pauta.pdf';
  deps = {
    files,
    stages: { stage: async () => ({ dir, projectName: 'Portal do Cliente', versions: [] }) },
    printer: {
      print: async (page: string, footer: string) => {
        printed.push({ html: page, footer });
        return new Uint8Array([37, 80, 68, 70]);
      },
    },
    pdf: {
      choose: async (name: string) => (names.push(name), chosen),
      write: async (path: string, bytes: Uint8Array) => void written.push({ path, bytes }),
    },
    // Exportar só lê: sem commits, sem relógio e sem saber se o agente trabalha.
  } as unknown as ArtifactsDeps;
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
});

it('grava o que está em aberto, na ordem do texto copiado, sem versão nem aprovação', async () => {
  await agenda(
    item('pergunta', 'Qual o prazo?') + item('pergunta', 'Já respondida?', 'resolvido') + item('pendencia', 'Ligar para o contador.', 'aberto', `{ reuniao: ${M1} }`),
    item('fala', 'Ficou de fora.'),
  );
  expect(await run()).toBe('C:/out/pauta.pdf');
  expect(names).toEqual(['portal-do-cliente-pauta-2026-12-11.pdf']);
  expect(written).toEqual([{ path: 'C:/out/pauta.pdf', bytes: new Uint8Array([37, 80, 68, 70]) }]);
  expect(html()).toContain('<h1>Pauta da próxima reunião</h1>');
  expect(html()).toContain('<p class="projeto">Portal do Cliente</p>');
  expect(html()).toContain('Montada em 11/12/2026.');
  expect(html()).toContain('<li>Qual o prazo? (sem fala de origem)</li>');
  expect(html().indexOf('Qual o prazo?')).toBeLessThan(html().indexOf('Ligar para o contador.'));
  expect(html()).toContain('1 item ficou de fora desta pauta.');
  expect(html()).not.toContain('Já respondida?');
  expect(html()).not.toContain('Ficou de fora.');
  expect(html()).not.toContain('<section class="capa">');
  expect(html()).not.toContain('<dl>');
  for (const word of ['Rascunho', 'Versão', 'Aprova', 'Commit']) expect(html() + printed[0]!.footer).not.toContain(word);
  expect(printed[0]!.footer).toContain('<span>Portal do Cliente · Pauta</span>');
});

it('o texto do item sai como veio, sem HTML, link nem imagem', async () => {
  const attack = '<img src=x> ![a](https://mal.example/p.png) [b](https://mal.example) `c` **d** tabela pedido_item_id ==e== <script>x()</script>';
  await agenda(item('pergunta', attack) + item('pergunta', '[x] não é caixa') + item('pergunta', 'C:\\_tmp\\.env') + item('pergunta', 'uma\nlinha\n\n## [t](https://mal.example)'), '');
  await run();
  for (const tag of ['<img', '<a ', '<script', '<em>', '<strong>', '<code>', 'class="caixa"', '<h3>[t]', '<h3><a']) expect(html()).not.toContain(tag);
  expect(html()).toContain('![a](https://mal.example/p.png) [b](https://mal.example) `c` **d** tabela pedido_item_id ==e== &#60;script&#62;');
  expect(html()).toContain('<li>[x] não é caixa (sem fala de origem)</li>');
  expect(html()).toContain('<li>C:\\_tmp\\.env (sem fala de origem)</li>');
  expect(html()).toContain('<li>uma linha ## [t](https://mal.example) (sem fala de origem)</li>');
});

it('código com cara de id de reunião e entidade HTML saem como no texto copiado', async () => {
  await agenda(item('pergunta', 'Pedido 1234-56-78-9012 sumiu?') + item('pergunta', 'Ver 2026-12-10-1400') + item('pergunta', 'Mostra &lt;b&gt; e &amp; ou &?', 'aberto', '{ reuniao: "a&lt;b" }'));
  await run();
  expect(html()).toContain('<li>Pedido 1234-56-78-9012 sumiu? (');
  expect(html()).toContain('<li>Ver 2026-12-10-1400 (');
  expect(html()).toContain('<li>Mostra &#38;lt;b&#38;gt; e &#38;amp; ou &#38;? (reunião de a&#38;lt;b,');
});

it('a reunião de origem editada à mão também não vira link', async () => {
  await agenda(item('pergunta', 'Qual?', 'aberto', '{ reuniao: "[y](https://mal.example)" }'));
  await run();
  expect(html()).not.toContain('<a ');
});

it('leva logotipo, empresa, cor e rodapé do modelo, sem capa nem seções', async () => {
  await agenda(item('pergunta', 'Qual o prazo?'));
  await write('modelo/documento.yaml', 'empresa: Acme\nlogotipo: logo.png\ncor: "#146e58"\nrodape: Confidencial\ncapa: sim\nsecoes:\n  - { titulo: Perguntas em aberto, ocultar: sim }\n  - { titulo: Pendências, nome: Outra }\n');
  await files.writeBytes(dir, 'modelo/logo.png', new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1]));
  await run();
  for (const part of ['data:image/png;base64,', 'Acme', '#146e58', 'Qual o prazo?', '<h3>Perguntas em aberto</h3>']) expect(html()).toContain(part);
  expect(html()).not.toContain('<section class="capa">');
  expect(html()).not.toContain('Seções omitidas');
  expect(printed[0]!.footer).toContain('Confidencial<br>Portal do Cliente · Pauta</span>');
});

it('modelo quebrado faz a exportação falhar antes do seletor', async () => {
  await agenda(item('pergunta', 'Qual?'));
  await write('modelo/documento.yaml', 'cor: azul\n');
  await expect(run()).rejects.toThrow('documento.yaml tem um erro');
  expect(names).toEqual([]);
});

it('cancelar o seletor não imprime nem grava', async () => {
  await agenda(item('pergunta', 'Qual?'));
  chosen = null;
  expect(await run()).toBeNull();
  expect(printed).toEqual([]);
  expect(written).toEqual([]);
});

it('recusa sem pauta, com a pauta quebrada e sem item em aberto', async () => {
  await expect(run()).rejects.toThrow('Monte a pauta antes de exportar');
  await write('projeto/pauta.yaml', 'itens: [\n');
  await expect(run()).rejects.toThrow('está com erro');
  await agenda(item('pergunta', 'Qual?', 'resolvido'));
  await expect(run()).rejects.toThrow('nenhum item em aberto');
  await agenda('');
  await expect(run()).rejects.toThrow('nenhum item em aberto');
  expect(names).toEqual([]);
});

it('o que muda ou some durante o seletor não entra no PDF', async () => {
  await agenda(item('pergunta', 'Qual o prazo?'));
  await write('modelo/documento.yaml', 'empresa: Acme\n');
  deps.pdf.choose = async () => {
    await rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    return 'C:/out/pauta.pdf';
  };
  expect(await run()).toBe('C:/out/pauta.pdf');
  expect(html()).toContain('<li>Qual o prazo? (sem fala de origem)</li>');
  expect(html()).toContain('Acme');
  expect(written).toHaveLength(1);
});

it('impressão que falha é erro, e nada é gravado', async () => {
  await agenda(item('pergunta', 'Qual?'));
  deps.printer.print = async () => {
    throw new Error('Printing failed');
  };
  await expect(run()).rejects.toThrow('Printing failed');
  expect(written).toEqual([]);
});
