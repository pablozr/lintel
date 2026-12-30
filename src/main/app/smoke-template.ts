import { commitExample } from './smoke-fixture';
import { smokeUi } from './smoke-ui';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { app, nativeImage, type BrowserWindow } from 'electron';
import { FsArtifactFiles, refreshStage } from '../modules/artifacts';
import { GitRepo } from '../platform/git';

const item = (id: string, text: string, criterion: string) => `  - id: ${id}
    texto: ${text}
    criterios: ["${criterion}"]
    inferido: true
`;
const REQUIREMENTS = `projeto: Pedidos
funcionais:
${item('RF-01', 'Quando o cliente confirmar o pedido, o sistema deve enviar um e-mail de confirmação.', 'O cliente recebe o e-mail em até 1 minuto.')}${item('RF-02', 'O sistema deve enviar a lista de pedidos do mês à contabilidade.', 'A lista do mês chega à contabilidade.')}nao_funcionais:
${item('RNF-01', 'O sistema deve responder em menos de 2 segundos.', 'A página abre em até 2 s.')}regras:
${item('RN-01', 'Pedido acima de R$ 1.000 precisa de aprovação do gerente.', 'Um pedido de R$ 1.000,01 espera o gerente.')}glossario:
  - termo: Pedido
    definicao: Compra confirmada pelo cliente.
perguntas:
  - id: P-01
    pergunta: Estes itens valem como estão escritos?
    sobre: [RF-01, RF-02, RNF-01, RN-01]
`;

/** Um logotipo de exemplo, desenhado aqui: um quadrado verde com três barras. */
export function smokeLogo(): Buffer {
  const width = 300;
  const height = 80;
  const pixels = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const square = x < 80;
      const bar = x >= 100 && [8, 32, 56].some((top, i) => y >= top && y < top + 16 && x < width - i * 60);
      const stripe = square && x + y > 60 && x + y < 92;
      if (!bar && !square) continue;
      // BGRA.
      pixels.set(stripe ? [255, 255, 255, 255] : [88, 110, 20, 255], (y * width + x) * 4);
    }
  }
  return nativeImage.createFromBitmap(pixels, { width, height }).toPNG();
}

/** Exporta o PDF, configura o modelo pela tela, exporta de novo e confere que só a apresentação mudou (ADR-0041). */
export async function templateThroughUi(
  win: BrowserWindow,
  js: <T>(code: string) => Promise<T>,
  waitForInRenderer: string,
  project: { id: string; dir: string },
  printer: import('./container').Services['artifacts']['printer'],
  report: Record<string, unknown>,
  checks: Record<string, boolean>,
): Promise<void> {
  const { dir } = project;
  const { shot, click, has, text, approve, reopen, dialog, shots } = smokeUi(win, js, waitForInRenderer);
  const git = new GitRepo(dir);
  const read = (path: string) => readFileSync(join(dir, path), 'utf8');
  win.setContentSize(1440, 900);

  const source = join(dir, 'requisitos', 'requisitos.yaml');
  mkdirSync(dirname(source), { recursive: true });
  writeFileSync(source, REQUIREMENTS);
  const { problems } = await refreshStage({ files: new FsArtifactFiles() }, 'requisitos', dir, 'requisitos');
  report['problemas'] = problems;
  checks['checagemLimpa'] = problems.length === 0;
  await commitExample(js, project, 'requisitos', 'requisitos: exemplo');
  const openStage = () => reopen('requisitos', '[data-testid="export-pdf"]');
  await openStage();
  checks['aprovou'] = await approve('Marina');
  const requirements = [read('requisitos/requisitos.yaml'), read('requisitos/requisitos.md')];

  // Confere o documento entregue ao printToPDF e os mesmos bytes no destino.
  const print = printer.print;
  const documents: { html: string; footer: string; bytes: Buffer }[] = [];
  printer.print = async (html, footer) => {
    const bytes = Buffer.from(await print.call(printer, html, footer));
    documents.push({ html, footer, bytes });
    return bytes;
  };
  const pdf = join(dirname(app.getPath('userData')), 'smoke.pdf');
  const exportPdf = async (name: string) => {
    const count = documents.length;
    await openStage();
    await click('[data-testid="export-pdf"]');
    for (let i = 0; i < 200 && (documents.length === count || !(await has('[data-testid="pdf-saved"]'))); i++)
      await new Promise((resolve) => setTimeout(resolve, 100));
    const bytes = readFileSync(pdf);
    checks[`pdf${name}`] = bytes.subarray(0, 5).toString() === '%PDF-' && documents.length > count && documents.at(-1)!.bytes.equals(bytes);
    if (shots) copyFileSync(pdf, join(shots, `modelo-${name}.pdf`));
    return documents.at(-1)!;
  };

  const plain = await exportPdf('sem');

  const template = dialog('template', 'company');
  const set = (selector: string, value: string) => js(`(${waitForInRenderer})(${JSON.stringify(selector)}).then((el) => {
    el.value = ${JSON.stringify(value)};
    el.dispatchEvent(new Event('input'));
  })`);
  await template.open();
  await template.type('Acme Sistemas');
  await set('[data-testid="template-color"]', '#146e58');
  await set('[data-testid="template-footer"]', 'Confidencial: uso do cliente');
  await click('[data-testid="template-logo"]');
  checks['mostraOLogotipo'] = (await has('[data-testid="template-logo-remove"]'))
    && (await js<boolean>(`document.querySelector('[data-testid="template-logo-preview"]')?.naturalWidth === 300`));
  await set('[aria-label="Nome no PDF para Requisitos não funcionais"]', 'Qualidade');
  await click('[aria-label="Subir Requisitos não funcionais"]');
  await click('[aria-label="Ocultar Glossário"]');
  await shot('modelo-dialogo');
  report['erroAoSalvar'] = await template.save();
  checks['salvou'] = report['erroAoSalvar'] === null;
  report['yaml'] = read('modelo/documento.yaml');
  checks['commitSoDoModelo'] = (await git.fileAt('HEAD', 'modelo/documento.yaml')) !== null && (await git.fileAt('HEAD', 'modelo/logotipo.png')) !== null;

  const styled = await exportPdf('com');
  checks['htmlMudou'] = styled.html !== plain.html && !styled.bytes.equals(plain.bytes);
  checks['marcaNoPdf'] = ['data:image/png;base64,', 'Acme Sistemas', '#146e58', '<h3>Qualidade</h3>', '<dt>Seções omitidas</dt><dd>Glossário</dd>']
    .every((part) => styled.html.includes(part)) && styled.footer.includes('Confidencial');
  checks['ocultou'] = plain.html.includes('Compra confirmada') && !styled.html.includes('Compra confirmada');
  checks['requisitosIguais'] = requirements.every((text, i) => text === [read('requisitos/requisitos.yaml'), read('requisitos/requisitos.md')][i]);
  checks['aprovacaoVale'] = styled.html.includes('Aprovado por Marina') && styled.footer.includes('· v');
  checks['mesmoCommit'] = /commit [0-9a-f]{12}/.exec(plain.footer)?.[0] === /commit [0-9a-f]{12}/.exec(styled.footer)?.[0];

  // Reabre com o que foi salvo, tira a capa e confere que nada some.
  await template.open();
  checks['guardouOsValores'] = await js<boolean>(`document.querySelector('[data-testid="template-company"]').value === 'Acme Sistemas'
    && document.querySelector('[data-testid="template-section"] input').placeholder.length > 0
    && !!document.querySelector('[data-testid="template-logo-preview"]')`);
  await click('[data-testid="template-cover"]');
  checks['salvouSemCapa'] = (await template.save()) === null;
  const compact = await exportPdf('sem-capa');
  checks['semCapa'] = compact.html.includes('<header class="topo">') && compact.html.includes('Aprovado por Marina') && compact.html.includes('<dt>Commit</dt>');

  await template.open();
  await click('[data-testid="template-reset"]');
  checks['perguntaCitaOProjeto'] = (await text('[data-testid="confirm-dialog"][open]')).includes('Projeto do smoke');
  await click('[data-testid="confirm-yes"]');
  for (let i = 0; i < 100 && (await js<boolean>(`!!document.querySelector('[data-testid="template-dialog"]')`)); i++)
    await new Promise((resolve) => setTimeout(resolve, 100));
  const back = await exportPdf('padrao');
  checks['voltouAoPadrao'] = back.html === plain.html && back.footer === plain.footer;
  printer.print = print;

  // Logotipo grande em projeto grande passa de 2 MB, o limite de uma URL no Chromium.
  const big = `<!DOCTYPE html><meta charset="utf-8"><p>grande</p><!--${'a'.repeat(3 * 1024 * 1024)}-->`;
  checks['pdfAcimaDe2MB'] = Buffer.from(await printer.print(big, '<span></span>')).subarray(0, 5).toString() === '%PDF-';
}
